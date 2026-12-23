/**
 * Regrava os CPFs num formato único: só os 11 dígitos, IV aleatório e blind index (cpf_hash) calculado sobre os dígitos.
 *
 * Contas antigas indexaram o CPF como foi digitado, então "123.456.789-09" e "12345678909" geravam hashes diferentes e
 * permitiam duas contas para a mesma pessoa. Contas que já estão nessa situação são só listadas: decidir qual fica
 * é trabalho humano. É idempotente.
 *
 * Uso:
 *   bun run cpf:reencrypt:dry   # só relata
 *   bun run cpf:reencrypt       # aplica
 *
 * Migração de chave: CPFs antigos foram cifrados com a chave derivada de JWT_PASSWORD. Rode com CPF_ENCRYPTION_KEY e
 * CPF_INDEX_SECRET (novos) definidos e com o JWT_PASSWORD e CPF_ENCRYPTION_SALT ORIGINAIS ainda no ambiente.
 * Só depois disso troque/rotacione JWT_PASSWORD.
 */
import { eq } from "drizzle-orm";
import { user } from "../src/db/schema.js";
import { assertCpfConfig, decryptCPF, decryptCPFLegacy, encryptCPF, hashCPF, normalizarCPF } from "../src/lib/cpf.js";
import { conectarPeloAmbiente, type Db } from "../src/lib/db.js";
import { resumoDoErro } from "../src/lib/erros.js";

/** Tenta a chave nova; se falhar (GCM rejeita a tag), cai para a chave antiga derivada de JWT_PASSWORD. */
function decifrar(cpf: string): string {
    try {
        return decryptCPF(cpf);
    } catch {
        return decryptCPFLegacy(cpf);
    }
}

async function regravarCpfs(db: Db, { aplicar }: { aplicar: boolean }) {
    const contas = await db.select({ id: user.id, cpf: user.cpf, cpf_hash: user.cpf_hash }).from(user);
    const porHash = new Map<string, { id: string; cpf: string; hashAtual: string | null }[]>();
    const resultado = { total: contas.length, regravados: 0, jaOk: 0, duplicados: [] as string[][], falhas: [] as string[] };

    for (const conta of contas) {
        try {
            const cpf = normalizarCPF(decifrar(conta.cpf));
            const hash = hashCPF(cpf);
            porHash.set(hash, [...(porHash.get(hash) ?? []), { id: conta.id, cpf, hashAtual: conta.cpf_hash }]);
        } catch {
            resultado.falhas.push(conta.id);
        }
    }

    for (const [hash, grupo] of porHash) {
        if (grupo.length > 1) {
            resultado.duplicados.push(grupo.map((c) => c.id));
            continue;
        }
        const [conta] = grupo;
        if (conta.hashAtual === hash) {
            resultado.jaOk++;
            continue;
        }
        if (aplicar) {
            await db.update(user).set({ cpf: encryptCPF(conta.cpf), cpf_hash: hash }).where(eq(user.id, conta.id));
        }
        resultado.regravados++;
    }

    return resultado;
}

async function main() {
    assertCpfConfig();
    const aplicar = !process.argv.includes("--dry-run");
    const { db, encerrar } = conectarPeloAmbiente();

    try {
        const r = await regravarCpfs(db, { aplicar });

        console.log(`Contas:     ${r.total}${aplicar ? "" : " (dry-run: nada foi gravado)"}`);
        console.log(`Regravados: ${r.regravados}`);
        console.log(`Já OK:      ${r.jaOk}`);
        console.log(`Mesmo CPF em mais de uma conta: ${r.duplicados.length}`);
        for (const ids of r.duplicados) console.log(`  - ${ids.join(", ")}`);
        console.log(`Falhas:     ${r.falhas.length}`);
        for (const id of r.falhas) console.log(`  - ${id}`);

        if (r.falhas.length > 0) {
            console.error("\nConfira se JWT_PASSWORD/CPF_ENCRYPTION_SALT ainda são os usados no cadastro original.");
            process.exitCode = 1;
        }
    } finally {
        await encerrar();
    }
}

if (import.meta.main) {
    main().catch((err) => {
        console.error("Erro:", resumoDoErro(err));
        process.exit(1);
    });
}

export { regravarCpfs };
