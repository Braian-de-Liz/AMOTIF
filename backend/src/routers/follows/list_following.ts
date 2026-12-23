import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { list_following_schema } from "../../schemas/follows/list_following.schema.js";
import { and, desc, eq, lt } from "drizzle-orm";
import { autorResumo } from "../../db/consultas.js";
import { follows, user } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";

const list_following: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/following", list_following_schema, async (request, reply) => {
        const UserId = request.user.id;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const rawFollows = await Fastify.db.select({
            followerId: follows.followerId,
            followingId: follows.followingId,
            createdAt: follows.createdAt,
            following: { ...autorResumo, bio: user.bio }
        })
            .from(follows)
            .innerJoin(user, eq(user.id, follows.followingId))
            .where(and(eq(follows.followerId, UserId), cursor && lt(follows.createdAt, cursor)))
            .orderBy(desc(follows.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(rawFollows, limit, (linha) => linha.createdAt.toISOString());

        const following = itens.map(f => ({
            followerId: f.followerId,
            followingId: f.followingId,
            createdAt: f.createdAt.toISOString(),
            following: f.following
        }));

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Seguindo listados com sucesso",
            following,
            total: following.length,
            nextCursor
        });

    });

}

export { list_following };
