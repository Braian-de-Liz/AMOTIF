// Passagem de um banco do tempo do Prisma para o Drizzle, e scripts de manutenção.
import { beforeEach, describe, expect, it } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { readFileSync } from "node:fs";
import * as t from "../src/db/schema.js";
import { encryptCPF, decryptCPF, hashCPF } from "../src/lib/cpf.js";
import type { Db } from "../src/lib/db.js";
import { hashRefreshToken } from "../src/services/refreshToken.js";
import { registrarBaseline, verificar } from "../scripts/db_baseline.js";
import { regravarCpfs } from "../scripts/reencrypt_cpf.js";
import { criarUsuario, db, limparBanco, MIGRATIONS } from "./helpers/banco.js";

const SCHEMA_PRISMA = readFileSync(new URL("./fixtures/schema_prisma.sql", import.meta.url), "utf8");

async function bancoDoPrisma(extra = "") {
    const pg = new PGlite();
    await pg.exec(SCHEMA_PRISMA + extra);
    const conexao = drizzle(pg);
    return { pg, db: conexao as unknown as Db, migrar: () => migrate(conexao, { migrationsFolder: MIGRATIONS }) };
}

describe("Banco existente", () => {
    it("baseline + migrate preserva dados e sessões", async () => {
        const antigo = await bancoDoPrisma();
        const token = crypto.randomUUID();
        const [conta] = await antigo.db.insert(t.user).values({ nome_completo: "Maria", email: "m@x.com", senha: "h", cpf: "c" }).returning();
        await antigo.db.insert(t.refreshToken).values({ token, userId: conta.id, expiresAt: new Date(Date.now() + 60_000) });

        expect(await verificar(antigo.db)).toEqual({ diferencas: { faltando: [], diferente: [], sobrando: [] }, impedimentos: [] });
        expect(await registrarBaseline(antigo.db)).toBe("registrada");
        expect(await registrarBaseline(antigo.db)).toBe("ja_registrada");
        await antigo.migrar();
        await antigo.migrar();

        expect(await antigo.db.$count(t.user)).toBe(1);
        expect((await antigo.db.select().from(t.refreshToken))[0].token).toBe(hashRefreshToken(token));
        await antigo.pg.close();
    }, 30_000);

    it("aponta o que impede a troca e separa do que é inofensivo", async () => {
        const antigo = await bancoDoPrisma(`
            ALTER TABLE "RefreshToken" DROP COLUMN "used";
            DROP INDEX "User_email_key";
            CREATE INDEX "Extra_idx" ON "Like" ("createdAt");
            ALTER TABLE "User" ALTER COLUMN "cpf_hash" SET NOT NULL;`);
        const { diferencas, impedimentos } = await verificar(antigo.db);

        expect(impedimentos.map((i) => i.split(":")[0]).sort()).toEqual(["coluna RefreshToken.used", "indice User_email_key"]);
        expect(diferencas.sobrando.map((i) => i.split(":")[0])).toEqual(["indice Extra_idx"]);
        expect(diferencas.diferente.map((i) => i.split(":")[0])).toEqual(["nulo User.cpf_hash"]);
        await antigo.pg.close();
    }, 30_000);
});

describe("Regravar CPFs", () => {
    const MASCARA = "529.982.247-25";
    const DIGITOS = "52998224725";
    beforeEach(limparBanco);

    it("dry-run não grava; aplicar converte para dígitos; repetir não muda nada", async () => {
        await criarUsuario({ cpf: encryptCPF(MASCARA), cpf_hash: hashCPF(MASCARA) });

        expect(await regravarCpfs(db, { aplicar: false })).toMatchObject({ regravados: 1, jaOk: 0 });
        expect((await db.select().from(t.user))[0].cpf_hash).toBe(hashCPF(MASCARA));

        expect(await regravarCpfs(db, { aplicar: true })).toMatchObject({ regravados: 1, falhas: [] });
        const [conta] = await db.select().from(t.user);
        expect(conta.cpf_hash).toBe(hashCPF(DIGITOS));
        expect(decryptCPF(conta.cpf)).toBe(DIGITOS);

        expect(await regravarCpfs(db, { aplicar: true })).toMatchObject({ regravados: 0, jaOk: 1 });
    });

    it("contas duplicadas e ilegíveis são relatadas e ficam como estavam", async () => {
        const a = await criarUsuario({ cpf: encryptCPF(MASCARA), cpf_hash: hashCPF(MASCARA) });
        const b = await criarUsuario({ cpf: encryptCPF(DIGITOS), cpf_hash: hashCPF(DIGITOS) });
        const ruim = await criarUsuario({ cpf: "lixo" });

        const r = await regravarCpfs(db, { aplicar: true });
        expect(r.duplicados.map((ids) => ids.sort())).toEqual([[a.id, b.id].sort()]);
        expect(r.falhas).toEqual([ruim.id]);
        expect(r.regravados).toBe(0);
        expect(await db.$count(t.user)).toBe(3);
    });
});
