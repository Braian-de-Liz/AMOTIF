// O baseline do Drizzle precisa criar exatamente o mesmo banco que o schema do Prisma criava.
import { describe, expect, it } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { comparar, lerEstrutura } from "../scripts/comparar_schema.js";

async function estruturaDe(sql: string) {
    const pg = new PGlite();
    await pg.exec(sql);
    const estrutura = await lerEstrutura(async (q) => (await pg.query<Record<string, unknown>>(q)).rows);
    await pg.close();
    return estrutura;
}

const ler = (caminho: string) => readFileSync(new URL(caminho, import.meta.url), "utf8");

describe("Schema do Drizzle", () => {
    it("é idêntico ao último schema do Prisma", async () => {
        const prisma = await estruturaDe(ler("./fixtures/schema_prisma.sql"));
        const drizzle = await estruturaDe(ler("../drizzle/0000_baseline.sql"));

        expect(prisma.size).toBeGreaterThan(200);
        expect(comparar(prisma, drizzle)).toEqual({ faltando: [], diferente: [], sobrando: [] });
    }, 30_000);
});
