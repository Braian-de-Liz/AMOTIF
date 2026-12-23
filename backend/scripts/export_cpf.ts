/**
 * Extração pontual de CPF por usuário (suporte / prova de autoria).
 *
 * Decifra o CPF de UM usuário e lista os projetos dele.
 * Uso local apenas, por quem tem acesso aos segredos do servidor.
 * ATENÇÃO LGPD: a saída contém dado pessoal sensível. Não compartilhe.
 *
 * Uso:
 *   bun run scripts/export_cpf.ts --email usuario@email.com
 *   bun run scripts/export_cpf.ts --id <uuid>
 */
import { asc, eq } from "drizzle-orm";
import { primeiro } from "../src/db/consultas.js";
import { projeto, user } from "../src/db/schema.js";
import { decryptCPF } from "../src/lib/cpf.js";
import { conectarPeloAmbiente } from "../src/lib/db.js";
import { resumoDoErro } from "../src/lib/erros.js";
import { emailIgual } from "../src/lib/normalizar_email.js";

function getArg(flag: string): string | undefined {
    const i = process.argv.indexOf(flag);
    return i !== -1 ? process.argv[i + 1] : undefined;
}

async function main() {
    const email = getArg("--email");
    const id = getArg("--id");
    if (!email && !id) throw new Error("Informe --email <email> ou --id <uuid>.");

    const { db, encerrar } = conectarPeloAmbiente();
    try {
        const conta = await primeiro(
            db.select().from(user).where(id ? eq(user.id, id) : emailIgual(user.email, email!)).limit(1)
        );
        if (!conta) throw new Error("Usuário não encontrado.");

        const projetos = await db.select({ id: projeto.id, titulo: projeto.titulo, createdAt: projeto.createdAt })
            .from(projeto)
            .where(eq(projeto.userId, conta.id))
            .orderBy(asc(projeto.createdAt));

        console.log("--- Dossiê de autoria ---");
        console.log(`Usuário:  ${conta.nome_completo} (${conta.email})`);
        console.log(`ID:       ${conta.id}`);
        console.log(`CPF:      ${decryptCPF(conta.cpf)}`);
        console.log(`Cadastro: ${conta.createdAt.toISOString()}`);
        console.log(`Projetos criados: ${projetos.length}`);
        for (const p of projetos) {
            console.log(`  - ${p.titulo} (${p.id}) em ${p.createdAt.toISOString()}`);
        }
    } finally {
        await encerrar();
    }
}

main().catch((err) => {
    console.error("Erro:", resumoDoErro(err));
    process.exit(1);
});
