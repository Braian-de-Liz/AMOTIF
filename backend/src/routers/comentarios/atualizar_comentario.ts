import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { atualizar_comentario_schema } from "../../schemas/comentarios/comentarios.schema.js";
import { contextoDaCamada } from "../../lib/permissoes.js";
import { selecionarComentarios, serializarComentario } from "./comum.js";
import { eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { comentario } from "../../db/schema.js";

const atualizar_comentario: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.patch("/comentarios/:id", atualizar_comentario_schema, async (request, reply) => {
        const { id } = request.params;
        const { resolvido } = request.body;
        const texto = request.body.texto?.trim();
        const userId = request.user.id;

        const atual = await primeiro(
            Fastify.db.select({ camadaId: comentario.camadaId, autorId: comentario.autorId })
                .from(comentario)
                .where(eq(comentario.id, id))
        );
        const ctx = atual && await contextoDaCamada(Fastify, atual.camadaId, userId);

        if (!atual || !ctx || !ctx.papel) {
            return reply.status(404).send({ status: "erro", mensagem: "Comentário não encontrado." });
        }

        const eAutor = atual.autorId === userId;

        // Texto: só quem escreveu.
        if (texto !== undefined && !eAutor) {
            return reply.status(403).send({ status: "erro", mensagem: "Ação negada: só o autor pode editar o comentário." });
        }
        if (texto !== undefined && !texto) {
            return reply.status(400).send({ status: "erro", mensagem: "O comentário não pode ficar vazio." });
        }

        // Resolver: quem escreveu, o autor da camada, o dono ou um produtor.
        const podeResolver = eAutor || ctx.camada.userId === userId || ctx.papel === "DONO" || ctx.papel === "PRODUTOR";
        if (resolvido !== undefined && !podeResolver) {
            return reply.status(403).send({ status: "erro", mensagem: "Ação negada: você não pode resolver este comentário." });
        }

        await primeiroOu404(
            Fastify.db.update(comentario).set({ texto, resolvido }).where(eq(comentario.id, id)).returning({ id: comentario.id })
        );
        const atualizado = await primeiroOu404(selecionarComentarios(Fastify.db, eq(comentario.id, id)));

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Comentário atualizado.",
            comentario: serializarComentario(atualizado)
        });
    });
};

export { atualizar_comentario };
