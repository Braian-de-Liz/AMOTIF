// Papéis efetivos de um usuário dentro de um projeto e o que cada um pode fazer.
// DONO não é um valor do enum PapelColaborador: é quem criou o projeto (Projeto.userId).
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { primeiro } from "../db/consultas.js";
import { camada as tCamada, colaborador, layerVersion, projeto as tProjeto } from "../db/schema.js";

type PapelEfetivo = "DONO" | "PRODUTOR" | "MUSICO" | "OUVINTE";

type Acao = "enviarCamada" | "aprovarCamada" | "comentar";

const PERMISSOES: Record<Acao, readonly PapelEfetivo[]> = {
    enviarCamada: ["DONO", "PRODUTOR", "MUSICO"],
    aprovarCamada: ["DONO", "PRODUTOR"],
    comentar: ["DONO", "PRODUTOR", "MUSICO", "OUVINTE"],
};

/** Papel do usuário no projeto, ou null se ele não for dono nem colaborador. */
async function papelNoProjeto(
    Fastify: FastifyInstance,
    projeto: { id: string; userId: string },
    userId: string
): Promise<PapelEfetivo | null> {
    if (projeto.userId === userId) return "DONO";

    const participacao = await primeiro(
        Fastify.db.select({ papel: colaborador.papel })
            .from(colaborador)
            .where(and(eq(colaborador.userId, userId), eq(colaborador.projetoId, projeto.id)))
    );

    return participacao?.papel ?? null;
}

function pode(papel: PapelEfetivo | null, acao: Acao): boolean {
    return papel !== null && PERMISSOES[acao].includes(papel);
}

/**
 * Carrega uma camada ativa (camada e projeto não apagados) com o papel do usuário no projeto.
 * Devolve null se a camada não existir para efeitos de API (404).
 */
async function contextoDaCamada(Fastify: FastifyInstance, camadaId: string, userId: string) {
    const camada = await primeiro(
        Fastify.db.select({
            id: tCamada.id,
            userId: tCamada.userId,
            deletedAt: tCamada.deletedAt,
            nome_trilha: tCamada.nome_trilha,
            versaoAtual: layerVersion.versionNumber,
            projeto: {
                id: tProjeto.id,
                userId: tProjeto.userId,
                titulo: tProjeto.titulo,
                deletedAt: tProjeto.deletedAt
            }
        })
            .from(tCamada)
            .innerJoin(tProjeto, eq(tProjeto.id, tCamada.projetoId))
            .leftJoin(layerVersion, eq(layerVersion.id, tCamada.currentVersionId))
            .where(eq(tCamada.id, camadaId))
    );

    if (!camada || camada.deletedAt || camada.projeto.deletedAt) return null;

    const papel = await papelNoProjeto(Fastify, camada.projeto, userId);
    return { camada, papel };
}

export { papelNoProjeto, pode, contextoDaCamada, PERMISSOES, type PapelEfetivo, type Acao };
