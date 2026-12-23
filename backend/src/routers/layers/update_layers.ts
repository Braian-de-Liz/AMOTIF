import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_autor_ou_dono_layer } from "../../hooks/verificar_dono_layer.js";
import { update_layer_schema } from "../../schemas/layers/update_layer.schema.js";
import { createNewVersion } from "../../services/versionService.js";
import { isOwnedAudioUrl, normalizeAudioUrl } from "../../lib/storage_path.js";
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { camada } from "../../db/schema.js";

const update_layer: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_autor_ou_dono_layer);

    Fastify.put("/layer/:id", update_layer_schema, async (request, reply) => {
        const { id } = request.params;

        const { nome_trilha, instrumento_tag, delay_offset, volume_padrao, bpm_original, transposicao_semitons, mensagem, tag } = request.body;
        // Se o cliente devolver a URL assinada que recebeu, ela vale como a URL canônica do banco.
        const audio_url = normalizeAudioUrl(request.body.audio_url);
        const userId = request.user.id;

        const camadaAtual = await primeiro(Fastify.db.select().from(camada).where(eq(camada.id, id)));

        if (!camadaAtual) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Camada não encontrada."
            });
        }

        const audioMudou = camadaAtual.audio_url !== audio_url;

        if (audioMudou && !isOwnedAudioUrl(audio_url, userId)) {
            return reply.status(400).send({
                status: "erro",
                mensagem: "audio_url inválida: envie o arquivo pelo endpoint de upload."
            });
        }

        // Campos opcionais ausentes mantêm o valor atual.
        const novo = {
            delay_offset: delay_offset ?? camadaAtual.delay_offset,
            volume_padrao: volume_padrao ?? camadaAtual.volume_padrao,
            bpm_original: bpm_original === undefined ? camadaAtual.bpm_original : bpm_original,
            transposicao_semitons: transposicao_semitons ?? camadaAtual.transposicao_semitons
        };

        const dadosMudaram =
            audioMudou ||
            camadaAtual.nome_trilha !== nome_trilha ||
            camadaAtual.instrumento_tag !== instrumento_tag ||
            camadaAtual.delay_offset !== novo.delay_offset ||
            camadaAtual.volume_padrao !== novo.volume_padrao ||
            camadaAtual.bpm_original !== novo.bpm_original ||
            camadaAtual.transposicao_semitons !== novo.transposicao_semitons;

        // Versão e atualização da camada são gravadas juntas: ou as duas, ou nenhuma.
        await Fastify.db.transaction(async (tx) => {
            if (dadosMudaram) {
                await createNewVersion(tx, id, userId, {
                    audio_url,
                    nome_trilha,
                    instrumento_tag,
                    ...novo
                }, mensagem || `Atualização manual`, tag);
            }

            await tx.update(camada)
                .set({
                    nome_trilha,
                    audio_url,
                    instrumento_tag,
                    ...novo,
                    // Trocar o áudio de uma camada aprovada exige nova aprovação do dono do projeto.
                    // Mudar só BPM/tom não altera o arquivo, então a aprovação é mantida.
                    ...(audioMudou && camadaAtual.esta_aprovada ? { esta_aprovada: false } : {})
                })
                .where(eq(camada.id, id));
        });

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Camada atualizada com sucesso."
        });

    });

}

export { update_layer };
