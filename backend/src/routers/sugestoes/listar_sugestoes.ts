import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { listar_sugestoes_schema } from "../../schemas/sugestoes/listar_sugestoes.schema.js";
import { and, desc, eq, lt } from "drizzle-orm";
import { autorResumo, primeiro } from "../../db/consultas.js";
import { projeto, sugestao, user } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";

const listar_sugestoes: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/projetos/:id/sugestoes", listar_sugestoes_schema, async (request, reply) => {
        const { id: projetoId } = request.params;
        const { status } = request.query;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const alvo = await primeiro(
            Fastify.db.select({ deletedAt: projeto.deletedAt }).from(projeto).where(eq(projeto.id, projetoId))
        );

        if (!alvo || alvo.deletedAt) {
            return reply.status(404).send({
                status: "error",
                mensagem: "Projeto não encontrado"
            });
        }

        const sugestoes = await Fastify.db.select({
            id: sugestao.id,
            titulo: sugestao.titulo,
            descricao: sugestao.descricao,
            status: sugestao.status,
            autor: autorResumo,
            createdAt: sugestao.createdAt,
            updatedAt: sugestao.updatedAt
        })
            .from(sugestao)
            .innerJoin(user, eq(user.id, sugestao.autorId))
            .where(and(
                eq(sugestao.projetoId, projetoId),
                status && eq(sugestao.status, status),
                cursor && lt(sugestao.createdAt, cursor)
            ))
            .orderBy(desc(sugestao.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(sugestoes, limit, (linha) => linha.createdAt.toISOString());

        return reply.status(200).send({
            status: "success",
            mensagem: "Sugestões listadas com sucesso",
            sugestoes: itens.map(s => ({
                id: s.id,
                titulo: s.titulo,
                descricao: s.descricao,
                status: s.status,
                autor: s.autor,
                criado_em: s.createdAt.toISOString(),
                atualizado_em: s.updatedAt.toISOString()
            })),
            nextCursor
        });
    });
};

export { listar_sugestoes };
