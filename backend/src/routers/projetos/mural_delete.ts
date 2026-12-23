import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { schema_deleteMural } from "../../schemas/projetos/delete_postMural.schema.js";
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { muralPost, projeto } from "../../db/schema.js";

const Deletar_Comentario: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.delete("/projetos/:projetoId/mural/:comentarioId", schema_deleteMural, async (request, reply) => {
        const userId = request.user.id;
        const { projetoId, comentarioId } = request.params;

        const comentario = await primeiro(
            Fastify.db.select({ autorId: muralPost.autorId, projetoId: muralPost.projetoId, donoId: projeto.userId })
                .from(muralPost)
                .innerJoin(projeto, eq(projeto.id, muralPost.projetoId))
                .where(eq(muralPost.id, comentarioId))
        );

        if (!comentario || comentario.projetoId !== projetoId) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Comentário não encontrado"
            });
        }

        if (comentario.autorId !== userId && comentario.donoId !== userId) {
            return reply.status(403).send({
                status: "erro",
                mensagem: "Você não tem permissão para excluir este comentário"
            });
        }

        await Fastify.db.delete(muralPost).where(eq(muralPost.id, comentarioId));

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Comentário excluído com sucesso"
        });
    });
}

export { Deletar_Comentario };
