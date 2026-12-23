/**
 * Prepara para o Drizzle um banco que já existia na época do Prisma.
 *
 * A migration 0000 cria todas as tabelas, então não pode rodar num banco que já as tem. Este script compara o banco com
 * ela e, com --aplicar, só registra a 0000 como executada; nenhuma tabela do projeto é alterada.
 *
 * Uso:
 *   bun run db:baseline             # só compara (somente leitura)
 *   bun run db:baseline --aplicar   # compara e registra a 0000
 * Depois, `bun run db:migrate` aplica as próximas migrations normalmente.
 */
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { fileURLToPath } from "node:url";
import { conectarPeloAmbiente, type Db } from "../src/lib/db.js";
import { resumoDoErro } from "../src/lib/erros.js";
import { comparar, lerEstrutura, type Diferencas } from "./comparar_schema.js";

const PASTA = fileURLToPath(new URL("../drizzle", import.meta.url));

/** O Bun.sql devolve a lista de linhas; o PGlite, usado nos testes, um objeto com `rows`. */
function linhasDe(resultado: unknown) {
    return (Array.isArray(resultado) ? resultado : (resultado as { rows: unknown[] }).rows) as Record<string, unknown>[];
}

const consultarCom = (db: Db) => async (texto: string) => {
    return linhasDe(await db.execute(sql.raw(texto)));
};

async function estruturaEsperada() {
    const [baseline] = readMigrationFiles({ migrationsFolder: PASTA });
    const pg = new PGlite();
    try {
        for (const comando of baseline.sql) await pg.exec(comando);
        return await lerEstrutura(async (q) => (await pg.query<Record<string, unknown>>(q)).rows);
    } finally {
        await pg.close();
    }
}

/** O código não funciona sem isto: coluna/tabela/enum ausente ou de outro tipo, e índice único ausente. */
function impedimentos(d: Diferencas): string[] {
    return [...d.faltando, ...d.diferente].filter((linha) =>
        /^(enum|coluna) /.test(linha) || (/^indice /.test(linha) && /UNIQUE/.test(linha)));
}

async function verificar(db: Db) {
    const diferencas = comparar(await estruturaEsperada(), await lerEstrutura(consultarCom(db)));
    return { diferencas, impedimentos: impedimentos(diferencas) };
}

async function registrarBaseline(db: Db): Promise<"registrada" | "ja_registrada"> {
    const [baseline] = readMigrationFiles({ migrationsFolder: PASTA });
    return db.transaction(async (tx) => {
        // Mesma tabela que o migrator do Drizzle cria e consulta.
        await tx.execute(sql`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
        await tx.execute(sql`CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`);
        const existentes = linhasDe(await tx.execute(sql`SELECT 1 FROM "drizzle"."__drizzle_migrations" LIMIT 1`));
        if (existentes.length > 0) return "ja_registrada";

        await tx.execute(sql`INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES (${baseline.hash}, ${baseline.folderMillis})`);
        return "registrada";
    });
}

async function main() {
    const { db, encerrar } = conectarPeloAmbiente();
    try {
        const { diferencas, impedimentos: graves } = await verificar(db);

        const mostrar = (titulo: string, linhas: string[]) => {
            console.log(`\n${titulo}: ${linhas.length}`);
            for (const linha of linhas) console.log(`  - ${linha}`);
        };
        mostrar("Falta no banco", diferencas.faltando);
        mostrar("Diferente do esperado", diferencas.diferente);
        mostrar("Existe só no banco (inofensivo)", diferencas.sobrando);

        if (graves.length > 0) {
            mostrar("IMPEDEM a troca (corrija antes)", graves);
            console.log("\nNada foi gravado. Se faltam migrations do Prisma neste banco, aplique-as a partir da branch main"
                + " (bunx prisma migrate deploy) e rode este comando de novo.");
            process.exitCode = 1;
            return;
        }

        if (!process.argv.includes("--aplicar")) {
            console.log("\nNada foi gravado. Se as diferenças acima forem aceitáveis, rode de novo com --aplicar.");
            return;
        }

        const resultado = await registrarBaseline(db);
        console.log(resultado === "registrada"
            ? "\nMigration 0000 registrada. Agora rode: bun run db:migrate"
            : "\nEste banco já tem migrations do Drizzle registradas; nada a fazer.");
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

export { verificar, registrarBaseline };
