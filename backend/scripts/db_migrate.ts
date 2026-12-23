/**
 * Aplica as migrations pendentes de backend/drizzle no banco de DATABASE_URL.
 * Tudo roda numa transação: se uma falhar, nenhuma é gravada.
 */
import type { BunSQLDatabase } from "drizzle-orm/bun-sql";
import { migrate } from "drizzle-orm/bun-sql/migrator";
import { fileURLToPath } from "node:url";
import { conectarPeloAmbiente } from "../src/lib/db.js";
import { erroDoBanco, resumoDoErro } from "../src/lib/erros.js";

const PASTA = fileURLToPath(new URL("../drizzle", import.meta.url));

const { db, encerrar } = conectarPeloAmbiente();
try {
    await migrate(db as unknown as BunSQLDatabase, { migrationsFolder: PASTA });
    console.log("Migrations em dia.");
} catch (err) {
    console.error("Erro:", resumoDoErro(err));
    // 42P07 e 42710: tabela ou tipo já existe.
    if (["42P07", "42710"].includes(erroDoBanco(err)?.codigo ?? "")) {
        console.error("O banco já tem as tabelas. Se ele é da época do Prisma, rode antes: bun run db:baseline");
    }
    process.exitCode = 1;
} finally {
    await encerrar();
}
