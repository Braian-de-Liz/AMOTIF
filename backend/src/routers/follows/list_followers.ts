import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { list_followers_schema } from "../../schemas/follows/list_followers.schema.js";
import { and, desc, eq, lt } from "drizzle-orm";
import { autorResumo } from "../../db/consultas.js";
import { follows, user } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";

const list_followers: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/follows", list_followers_schema, async (request, reply) => {
        const UserId = request.user.id;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const totalSeguidores = await Fastify.db.$count(follows, eq(follows.followingId, UserId));

        const rawFollows = await Fastify.db.select({
            followerId: follows.followerId,
            followingId: follows.followingId,
            createdAt: follows.createdAt,
            follower: { ...autorResumo, bio: user.bio }
        })
            .from(follows)
            .innerJoin(user, eq(user.id, follows.followerId))
            .where(and(eq(follows.followingId, UserId), cursor && lt(follows.createdAt, cursor)))
            .orderBy(desc(follows.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(rawFollows, limit, (linha) => linha.createdAt.toISOString());

        const seguidores = itens.map(f => ({
            ...f,
            createdAt: f.createdAt.toISOString()
        }));

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Followers listados com sucesso",
            follows: seguidores,
            total: totalSeguidores,
            nextCursor
        });

    });

}
export { list_followers };
