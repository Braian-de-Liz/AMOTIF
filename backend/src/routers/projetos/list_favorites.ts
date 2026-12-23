import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { list_favorites_schema } from "../../schemas/projetos/favorites.schema.js";
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { totalCamadas, totalColaboradores } from "../../db/consultas.js";
import { favorite, projeto, user } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";


const Favorites_plugin: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/projetos/favoritos", list_favorites_schema, async (request, reply) => {
        
        const userId = request.user.id;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const favoritos_raw = await Fastify.db.select({
            createdAt: favorite.createdAt,
            projeto: {
                id: projeto.id,
                titulo: projeto.titulo,
                genero: projeto.genero,
                bpm: projeto.bpm,
                escala: projeto.escala,
                descricao: projeto.descricao,
                createdAt: projeto.createdAt
            },
            autor: { nome_completo: user.nome_completo, avatar_url: user.avatar_url },
            _count: { camadas: totalCamadas, colaboradores: totalColaboradores }
        })
            .from(favorite)
            .innerJoin(projeto, eq(projeto.id, favorite.projetoId))
            .innerJoin(user, eq(user.id, projeto.userId))
            .where(and(
                eq(favorite.userId, userId),
                isNull(projeto.deletedAt),
                cursor && lt(favorite.createdAt, cursor)
            ))
            .orderBy(desc(favorite.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(favoritos_raw, limit, (linha) => linha.createdAt.toISOString());

        const favoritos = itens.map((f) => ({
            ...f.projeto,
            autor: f.autor,
            _count: f._count,
            createdAt: f.projeto.createdAt.toISOString()
        }));

        return reply.status(200).send({
            status: 'sucesso',
            favoritos: favoritos,
            total: favoritos.length,
            nextCursor
        });

    });
}

export { Favorites_plugin };
