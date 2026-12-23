import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { favorite_toggle_schema } from "../../schemas/projetos/favorites.schema.js";
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { and, eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { favorite, projeto } from "../../db/schema.js";


const Toggle_favorite: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.post("/projetos/favoritos/:projetoId", favorite_toggle_schema, async (request, reply) => {
        const { projetoId } = request.params;
        const userId = request.user.id;

        const removidos = await Fastify.db.delete(favorite)
            .where(and(eq(favorite.userId, userId), eq(favorite.projetoId, projetoId)))
            .returning({ id: favorite.id });

        if (removidos.length > 0) {
            return reply.status(200).send({
                status: "sucesso",
                favoritado: false
            })
        }


        const alvo = await primeiro(
            Fastify.db.select({ deletedAt: projeto.deletedAt }).from(projeto).where(eq(projeto.id, projetoId))
        );

        if (!alvo || alvo.deletedAt) {
            Fastify.log.error("projeto não encontrado, 404");

            return reply.status(404).send({
                status: 'erro',
                mensagem: 'Projeto não encontrado.'
            });
        }

        await Fastify.db.insert(favorite).values({ userId, projetoId }).onConflictDoNothing();

        return reply.status(200).send({
            status: 'sucesso',
            favoritado: true
        });
    });
}

export { Toggle_favorite };
