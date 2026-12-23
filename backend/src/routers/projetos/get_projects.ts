import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_permissao } from "../../hooks/verificar_permissao.js";
import { get_schemaPROJETC } from "../../schemas/projetos/get_schemaPROJETC.js";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { projeto } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";

const Get_projects_user: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_permissao);

    Fastify.get("/projetos/:id/get", get_schemaPROJETC, async (request, reply) => {
        const { id } = request.params;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const projetos = await Fastify.db.select({
            id: projeto.id,
            titulo: projeto.titulo,
            genero: projeto.genero,
            descricao: projeto.descricao,
            bpm: projeto.bpm,
            escala: projeto.escala,
            createdAt: projeto.createdAt
        })
            .from(projeto)
            .where(and(eq(projeto.userId, id), isNull(projeto.deletedAt), cursor && lt(projeto.createdAt, cursor)))
            .orderBy(desc(projeto.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(projetos, limit, (linha) => linha.createdAt.toISOString());

        if (itens.length === 0) {
            return reply.status(200).send({
                status: 'sucesso',
                mensagem: 'O usuário ainda não possui projetos.',
                projetos: [],
                nextCursor: null
            });
        }

        return reply.status(200).send({
            status: 'sucesso',
            mensagem: 'Projetos encontrados com sucesso.',
            projetos: itens.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
            nextCursor
        });

    });
}

export { Get_projects_user };
