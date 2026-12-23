import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_dono_projeto } from "../../hooks/verificar_dono_projeto.js";
import { update_project_schema } from "../../schemas/projetos/update_project_schema.js";
import { isOwnedAudioUrl, normalizeAudioUrl } from "../../lib/storage_path.js";
import { eq } from "drizzle-orm";
import { primeiroOu404 } from "../../db/consultas.js";
import { projeto } from "../../db/schema.js";

const Update_project: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_dono_projeto());

    Fastify.patch("/projetos/:id", update_project_schema, async (request, reply) => {
        const { id } = request.params;
        const { titulo, descricao, genero, status, bpm, escala } = request.body;

        // Troca do áudio guia: o arquivo novo precisa ter sido enviado por quem está editando (o dono).
        const audio_guia = request.body.audio_guia === undefined ? undefined : normalizeAudioUrl(request.body.audio_guia);
        if (audio_guia !== undefined && !isOwnedAudioUrl(audio_guia, request.user.id)) {
            return reply.status(400).send({
                status: "erro",
                mensagem: "audio_guia inválido: envie o arquivo pelo endpoint de upload."
            });
        }

        const atualizado = await primeiroOu404(
            Fastify.db.update(projeto)
                // Campos undefined são ignorados pelo Drizzle; updatedAt explícito aceita até um corpo vazio.
                .set({ titulo, descricao, genero, status, bpm, escala, audio_guia, updatedAt: new Date() })
                .where(eq(projeto.id, id))
                .returning({
                    id: projeto.id,
                    titulo: projeto.titulo,
                    genero: projeto.genero,
                    status: projeto.status,
                    bpm: projeto.bpm,
                    descricao: projeto.descricao,
                    escala: projeto.escala,
                    updatedAt: projeto.updatedAt
                })
        );

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "projeto atualizado com sucesso",
            projeto: {
                ...atualizado,
                updatedAt: atualizado.updatedAt.toISOString()
            },
        });
    });
};

export { Update_project };
