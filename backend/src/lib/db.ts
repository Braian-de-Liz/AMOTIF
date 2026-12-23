import { SQL } from "bun";
import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sql";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { resumoDoErro } from "./erros.js";

/** Conexão ou transação: `tx` também é um `Db`, então os serviços aceitam os dois. */
export type Db = PgDatabase<PgQueryResultHKT, Record<string, never>>;

declare module "fastify" {
    interface FastifyInstance {
        db: Db;
    }
}

function conectar(url: string, max = 30) {
    const cliente = new SQL(url, {
        max,
        idleTimeout: 30,
        connectionTimeout: 10,
        // Sem statements nomeados: eles dependem de a conexão ser sempre a mesma, o que o pooler do Neon não garante.
        // Com eles, o Bun também serializa de novo o JSON que o Drizzle já serializou, e o jsonb é gravado como texto.
        prepare: false,
    });

    return { db: drizzle({ client: cliente }) as unknown as Db, encerrar: () => cliente.close() };
}

/** Para scripts de linha de comando. */
function conectarPeloAmbiente() {
    if (!Bun.env.DATABASE_URL) throw new Error("DATABASE_URL não definido");
    return conectar(Bun.env.DATABASE_URL, 2);
}

const db_plugin: FastifyPluginAsync = fp(async (Fastify) => {
    if (!Bun.env.DATABASE_URL) {
        throw new Error("A variável de ambiente DATABASE_URL não foi definida.");
    }

    const { db, encerrar } = conectar(Bun.env.DATABASE_URL);

    Fastify.addHook("onClose", async () => {
        await encerrar();
        Fastify.log.info("Conexões com o banco encerradas.");
    });

    try {
        await db.execute(sql`select 1`);
    } catch (err) {
        // O erro original pode conter a connection string; só o resumo vai para o log.
        throw new Error(`Não foi possível conectar ao banco: ${resumoDoErro(err)}`);
    }

    Fastify.decorate("db", db);
    Fastify.log.info("Banco conectado");
});

export { db_plugin, conectar, conectarPeloAmbiente };
