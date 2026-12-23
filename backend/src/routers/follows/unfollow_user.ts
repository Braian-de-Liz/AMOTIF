import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { unfollow_schema } from "../../schemas/follows/unfollow_user_schema.js";
import { and, eq } from "drizzle-orm";
import { primeiroOu404 } from "../../db/consultas.js";
import { follows } from "../../db/schema.js";

const Unfollow_route: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.delete("/follow/:id", unfollow_schema, async (request, reply) => {
        const { id } = request.params;
        const IdUser = request.user.id;

        await primeiroOu404(
            Fastify.db.delete(follows)
                .where(and(eq(follows.followerId, IdUser), eq(follows.followingId, id)))
                .returning({ followerId: follows.followerId })
        );

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Você deixou de seguir este músico."
        });

    });
}

export { Unfollow_route };
