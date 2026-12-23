// Os outros testes falam direto com o PGlite. Aqui a conexão é a de produção (Bun.sql), pela rede.
import { afterAll, beforeAll, expect, it } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as t from "../src/db/schema.js";
import { conectar, type Db } from "../src/lib/db.js";
import { erroDoBanco, resumoDoErro } from "../src/lib/erros.js";
import { MIGRATIONS } from "./helpers/banco.js";

const pg = new PGlite();
let servidor: PGLiteSocketServer;
let db: Db;
let encerrar: () => Promise<void>;

beforeAll(async () => {
    await migrate(drizzle(pg), { migrationsFolder: MIGRATIONS });
    servidor = new PGLiteSocketServer({ db: pg, host: "127.0.0.1", port: 0 });
    const porta = new Promise<number>((ok) => servidor.addEventListener("listening", (e) => ok((e as CustomEvent).detail.port)));
    await servidor.start();
    // O PGlite atende uma conexão por vez.
    ({ db, encerrar } = conectar(`postgresql://postgres:postgres@127.0.0.1:${await porta}/postgres?sslmode=disable`, 1));
}, 30_000);

afterAll(async () => {
    await encerrar();
    await servidor.stop();
    await pg.close();
});

const novoUsuario = (dados: Partial<typeof t.user.$inferInsert> = {}) =>
    db.insert(t.user).values({ nome_completo: "Ana", email: `${crypto.randomUUID()}@x.com`, senha: "h", cpf: "c", ...dados }).returning();

it("data e lista voltam como foram gravadas", async () => {
    const createdAt = new Date("2026-01-02T03:04:05.678Z");
    const instrumentos = ["Baixo, 'x'", 'B"q\\'];
    const [{ id }] = await novoUsuario({ createdAt, instrumentos });
    const [lido] = await db.select().from(t.user).where(eq(t.user.id, id));
    expect(lido).toMatchObject({ createdAt, instrumentos });
});

it("jsonb é gravado como objeto, não como texto", async () => {
    const [dono] = await novoUsuario();
    const audio_metadata = { duracao: 1.5, tags: ["a"] };
    const [projeto] = await db.transaction((tx) => tx.insert(t.projeto)
        .values({ titulo: "P", genero: "ROCK", audio_guia: "x", userId: dono.id, audio_metadata }).returning());
    expect(projeto.audio_metadata).toEqual(audio_metadata);
    const [{ tipo }] = await db.select({ tipo: sql<string>`jsonb_typeof(${t.projeto.audio_metadata})` })
        .from(t.projeto).where(eq(t.projeto.id, projeto.id));
    expect(tipo).toBe("object");
});

it("erro do Postgres é reconhecido, e a transação é desfeita", async () => {
    const [{ email }] = await novoUsuario();
    const antes = await db.$count(t.user);
    const err = await db.transaction(async (tx) => {
        await tx.delete(t.user);
        await tx.insert(t.user).values([1, 2].map(() => ({ nome_completo: "A", email, senha: "h", cpf: "c" })));
    }).then(() => null, (e: unknown) => e);

    expect(erroDoBanco(err)).toEqual({ codigo: "23505", restricao: "User_email_key", tabela: "User" });
    expect(resumoDoErro(err)).not.toContain(email);
    expect(await db.$count(t.user)).toBe(antes);
});

it("sem servidor, a falha é de conexão, também em transações", async () => {
    const fora = conectar("postgresql://x:segredo@127.0.0.1:1/x", 1);
    const consulta = await fora.db.select().from(t.user).then(() => null, (e: unknown) => e);
    const transacao = await fora.db.transaction((tx) => tx.select().from(t.user)).then(() => null, (e: unknown) => e);
    expect(erroDoBanco(consulta)).toEqual({ codigo: null });
    expect(erroDoBanco(transacao)).toEqual({ codigo: null });
    await fora.encerrar();
});
