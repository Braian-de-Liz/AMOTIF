import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { listar_comentarios_schema } from "../../schemas/comentarios/comentarios.schema.js";
import { contextoDaCamada, pode } from "../../lib/permissoes.js";
import { selecionarComentarios, serializarComentario } from "./comum.js";
import { asc, eq } from "drizzle-orm";
import { comentario } from "../../db/schema.js";

const listar_comentarios: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/layer/:id/comentarios", listar_comentarios_schema, async (request, reply) => {
        const { id } = request.params;

        const ctx = await contextoDaCamada(Fastify, id, request.user.id);
        if (!ctx) {
            return reply.status(404).send({ status: "erro", mensagem: "Camada não encontrada." });
        }

        // Comentários são notas de trabalho: só quem participa do projeto vê.
        if (!pode(ctx.papel, "comentar")) {
            return reply.status(403).send({ status: "erro", mensagem: "Ação negada: apenas participantes do projeto veem os comentários." });
        }

        const comentarios = await selecionarComentarios(Fastify.db, eq(comentario.camadaId, id))
            .orderBy(asc(comentario.segundos), asc(comentario.createdAt));

        return reply.status(200).send({
            status: "sucesso",
            comentarios: comentarios.map(serializarComentario)
        });
    });
};

export { listar_comentarios };
