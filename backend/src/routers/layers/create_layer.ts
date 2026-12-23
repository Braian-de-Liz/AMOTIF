import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { schema_layer } from "../../schemas/layers/create_schema_lyr.js";
import { createInitialVersion } from "../../services/versionService.js";
import { createMainBranchIfNotExists } from "../../services/branchService.js";
import { audioSigner } from "../../lib/signed_urls.js";
import { isOwnedAudioUrl, normalizeAudioUrl } from "../../lib/storage_path.js";
import { papelNoProjeto, pode } from "../../lib/permissoes.js";
import { eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { camada, notification, projeto } from "../../db/schema.js";
import { resumoDoErro } from "../../lib/erros.js";

const create_Layer: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.post("/layer/:projetoId", schema_layer, async (request, reply) => {
        const userId = request.user.id;
        const { projetoId } = request.params;
        const { nome_trilha, instrumento_tag, delay_offset, volume_padrao, bpm_original, transposicao_semitons, tag } = request.body;
        // Aceita também uma URL assinada devolvida pela API; no banco fica sempre a forma canônica.
        const audio_url = normalizeAudioUrl(request.body.audio_url);

        const check_project = await primeiro(
            Fastify.db.select({ userId: projeto.userId, titulo: projeto.titulo, deletedAt: projeto.deletedAt })
                .from(projeto)
                .where(eq(projeto.id, projetoId))
        );

        if (!check_project || check_project.deletedAt) {
            Fastify.log.error("projeto não existente");

            return reply.status(404).send({
                status: "erro",
                mensagem: "projeto não existente"
            });
        }

        // Só dono, produtores e músicos do projeto enviam camadas; ouvintes e usuários de fora não.
        const papel = await papelNoProjeto(Fastify, { id: projetoId, userId: check_project.userId }, userId);
        if (!pode(papel, "enviarCamada")) {
            return reply.status(403).send({
                status: "erro",
                mensagem: papel === "OUVINTE"
                    ? "Ação negada: ouvintes não podem enviar camadas."
                    : "Ação negada: apenas colaboradores do projeto podem enviar camadas."
            });
        }

        // O áudio precisa ter sido enviado pelo próprio usuário (diretório `${userId}/` no Storage).
        if (!isOwnedAudioUrl(audio_url, userId)) {
            return reply.status(400).send({
                status: "erro",
                mensagem: "audio_url inválida: envie o arquivo pelo endpoint de upload."
            });
        }

        // Camada, versão inicial e branch main são gravadas juntas: se uma etapa falhar, nada fica órfão.
        const nova_camada = await Fastify.db.transaction(async (tx) => {
            const nova = await primeiroOu404(
                tx.insert(camada)
                    .values({
                        nome_trilha,
                        audio_url,
                        instrumento_tag,
                        delay_offset,
                        volume_padrao,
                        bpm_original,
                        transposicao_semitons,
                        // Toda contribuição entra como pendente; só o dono do projeto aprova.
                        esta_aprovada: false,
                        projetoId,
                        userId
                    })
                    .returning()
            );

            await createInitialVersion(tx, nova.id, userId, nova, tag);
            await createMainBranchIfNotExists(tx, nova.id, userId);

            return nova;
        });

        if (userId !== check_project.userId) {

            try {
                await Fastify.db.insert(notification).values({
                    userId: check_project.userId,
                    actorId: userId,
                    projetoId,
                    tipo: "NEW_LAYER",
                    mensagem: `${request.user.nome} adicionou uma nova trilha ao seu projeto "${check_project.titulo}"!`
                });
                Fastify.log.info(`Notificação enviada para o usuário ${check_project.userId}`);
            }

            catch (err) {
                Fastify.log.error("Falha ao gerar notificação de nova camada: " + resumoDoErro(err));
            }

        }

        const sign = await audioSigner(Fastify.storage, [nova_camada.audio_url]);

        return reply.status(201).send({
            status: "sucesso",
            mensagem: "Colaboração enviada com sucesso!",
            camada: {
                id: nova_camada.id,
                nome_trilha: nova_camada.nome_trilha,
                audio_url: sign(nova_camada.audio_url),
                instrumento_tag: nova_camada.instrumento_tag,
                delay_offset: nova_camada.delay_offset,
                volume_padrao: nova_camada.volume_padrao,
                bpm_original: nova_camada.bpm_original,
                transposicao_semitons: nova_camada.transposicao_semitons,
                esta_aprovada: nova_camada.esta_aprovada,
                projetoId: nova_camada.projetoId,
                userId: nova_camada.userId,
                createdAt: nova_camada.createdAt.toISOString()
            }
        });
    });

}

export { create_Layer };
