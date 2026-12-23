import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { and, eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { follows, notification, user } from "../../db/schema.js";
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { resumoDoErro } from "../../lib/erros.js";
import { follow_schema } from "../../schemas/follows/follow_user_schema.js";

const follow_user: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.post("/follow/:followingId", follow_schema, async (request, reply) => {

        const { followingId } = request.params
        const followerId = request.user.id;

        if (followerId === followingId) {
            return reply.status(400).send({
                status: "erro",
                mensagem: "Você não pode seguir a si mesmo."
            });
        }

        const alvo = await primeiro(
            Fastify.db.select({ id: user.id }).from(user).where(eq(user.id, followingId))
        );

        if (!alvo) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Usuário não encontrado."
            });
        }

        const removidos = await Fastify.db.delete(follows)
            .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)))
            .returning({ followerId: follows.followerId });

        if (removidos.length > 0) {
            return reply.status(200).send({
                status: "sucesso",
                mensagem: "Deixou de seguir o músico",
                seguindo: false
            });
        }

        // Clique duplo: se outra requisição já criou, não duplica o registro nem a notificação.
        const criados = await Fastify.db.insert(follows)
            .values({ followerId, followingId })
            .onConflictDoNothing()
            .returning({ followerId: follows.followerId });

        if (criados.length > 0) {
            try {
                await Fastify.db.insert(notification).values({
                    userId: followingId,
                    actorId: followerId,
                    tipo: "NEW_FOLLOWER",
                    mensagem: `${request.user.nome} começou a seguir você!`
                });
            } catch (err) {
                Fastify.log.error("Erro ao criar notificação de follow: " + resumoDoErro(err));
            }
        }

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Agora você está seguindo este músico!",
            seguindo: true
        });
    });
}

export { follow_user };
