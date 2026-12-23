import { defineConfig } from "drizzle-kit";

// `generate` funciona sem banco; `studio` usa DATABASE_URL e o driver `pg` (só de desenvolvimento), porque o drizzle-kit
// não aceita o Bun.sql. As migrations são aplicadas por scripts/db_migrate.ts.
export default defineConfig({
    dialect: "postgresql",
    schema: "./src/db/schema.ts",
    out: "./drizzle",
    dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
