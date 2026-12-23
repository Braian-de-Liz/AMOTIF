import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { like_project_schema } from "../../schemas/likes/like.schema.js";
import { and, eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { like, notification, projeto } from "../../db/schema.js";

const Create_like: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.post("/like/:projetoId", like_project_schema, async (request, reply) => {

        const { projetoId } = request.params;
        const userId = request.user.id;

        const projetoAlvo = await primeiro(
            Fastify.db.select({ userId: projeto.userId, titulo: projeto.titulo, deletedAt: projeto.deletedAt })
                .from(projeto)
                .where(eq(projeto.id, projetoId))
        );

        if (!projetoAlvo || projetoAlvo.deletedAt) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Projeto não encontrado."
            });
        }

        const result = await Fastify.db.transaction(async (tx) => {
            const removidos = await tx.delete(like)
                .where(and(eq(like.userId, userId), eq(like.projetoId, projetoId)))
                .returning({ id: like.id });

            let liked = false;
            if (removidos.length === 0) {
                liked = true;
                // Clique duplo: se outra requisição já curtiu, não duplica a curtida nem a notificação.
                const criados = await tx.insert(like)
                    .values({ userId, projetoId })
                    .onConflictDoNothing()
                    .returning({ id: like.id });

                if (criados.length > 0 && projetoAlvo.userId !== userId) {
                    await tx.insert(notification).values({
                        userId: projetoAlvo.userId,
                        actorId: userId,
                        tipo: "NEW_LIKE",
                        mensagem: `${request.user.nome} curtiu seu projeto ${projetoAlvo.titulo}!`
                    });
                }
            }

            return { liked, count: await tx.$count(like, eq(like.projetoId, projetoId)) };
        });

        return reply.status(200).send({
            status: "sucesso",
            liked: result.liked,
            count: result.count
        });

    });
}

export { Create_like };
