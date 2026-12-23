// Postgres de verdade, em memória (PGlite), com as mesmas migrations de produção. Compartilhado por todos os testes.
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { fileURLToPath } from "node:url";
import * as t from "../../src/db/schema.js";
import type { Db } from "../../src/lib/db.js";

/** Usuário logado na maioria dos testes. */
export const USUARIO = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";

export const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

export const pglite = new PGlite();
const conexao = drizzle(pglite);
await migrate(conexao, { migrationsFolder: MIGRATIONS });

export const db = conexao as unknown as Db;

export async function limparBanco() {
    await db.execute(sql`TRUNCATE "User", "RefreshToken" CASCADE`);
}

export const bancoPlugin = fp(async (fastify: FastifyInstance) => {
    fastify.decorate("db", db);
});

// ---------- fábricas ----------
let sequencia = 0;

export async function criarUsuario(dados: Partial<typeof t.user.$inferInsert> = {}) {
    sequencia++;
    const [linha] = await db.insert(t.user).values({
        nome_completo: "Test User", email: `user${sequencia}@example.com`, senha: "sem-hash", cpf: "cifrado", ...dados,
    }).returning();
    return linha;
}

export async function criarProjeto(userId: string, dados: Partial<typeof t.projeto.$inferInsert> = {}) {
    const [linha] = await db.insert(t.projeto).values({
        titulo: "Projeto Teste", genero: "ROCK", audio_guia: "https://example.com/guia.mp3", userId, ...dados,
    }).returning();
    return linha;
}

/** Cria a camada com uma versão por item de `versoes`; a última é a atual. */
export async function criarCamada(
    projetoId: string,
    userId: string,
    dados: Partial<typeof t.camada.$inferInsert> = {},
    versoes: Partial<typeof t.layerVersion.$inferInsert>[] = [{}],
) {
    const base = { nome_trilha: "Baixo", instrumento_tag: "Baixo", audio_url: "https://example.com/camada.mp3" };
    const [linha] = await db.insert(t.camada).values({ ...base, projetoId, userId, ...dados }).returning();

    let atual: string | null = null;
    for (const [i, versao] of versoes.entries()) {
        const [v] = await db.insert(t.layerVersion).values({
            camadaId: linha.id, autorId: userId, versionNumber: i + 1, nome_trilha: linha.nome_trilha,
            instrumento_tag: linha.instrumento_tag, audio_url: linha.audio_url, delay_offset: linha.delay_offset,
            volume_padrao: linha.volume_padrao, bpm_original: linha.bpm_original,
            transposicao_semitons: linha.transposicao_semitons, ...versao,
        }).returning({ id: t.layerVersion.id });
        atual = v.id;
    }
    await db.update(t.camada).set({ currentVersionId: atual }).where(eq(t.camada.id, linha.id));
    return { ...linha, currentVersionId: atual };
}

export async function criarColaborador(projetoId: string, userId: string, papel: "PRODUTOR" | "MUSICO" | "OUVINTE" = "MUSICO") {
    await db.insert(t.colaborador).values({ projetoId, userId, papel });
}
