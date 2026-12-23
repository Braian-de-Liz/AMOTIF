import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_autor_ou_dono_layer } from "../../hooks/verificar_dono_layer.js";
import { delete_lay_schema } from "../../schemas/layers/delete_a_layer.js";
import { deleteOwnedAudios } from "../../lib/safe_delete.js";
import { eq } from "drizzle-orm";
import { camada, layerBranch } from "../../db/schema.js";
import { audiosDasCamadas } from "../../services/audioRefs.js";

const delete_layer: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    // Autor da camada ou dono do projeto.
    Fastify.addHook("preHandler", verificar_autor_ou_dono_layer);

    Fastify.delete("/layer/:id", delete_lay_schema, async (request, reply) => {

        const { id } = request.params;

        const refs = await audiosDasCamadas(Fastify.db, eq(camada.id, id));

        // As branches apontam para versões com ON DELETE RESTRICT: precisam sair antes da camada (que leva as versões em cascata).
        await Fastify.db.transaction(async (tx) => {
            await tx.delete(layerBranch).where(eq(layerBranch.camadaId, id));
            await tx.delete(camada).where(eq(camada.id, id));
        });

        // Arquivos só depois do banco: uma falha no Storage não impede a exclusão nem deixa a camada sem áudio.
        // Só apaga arquivos dentro do diretório de quem os enviou (bloqueia URLs forjadas/legadas).
        await deleteOwnedAudios(Fastify, refs);

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Camada removida"
        });
    });
};

export { delete_layer };
