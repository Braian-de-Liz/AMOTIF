import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { schema_details_project } from "../../schemas/projetos/get_one_project.js";
import { audioSigner } from "../../lib/signed_urls.js";
import { papelNoProjeto } from "../../lib/permissoes.js";
import { and, asc, eq, isNull } from "drizzle-orm";
import { autorResumo, contar, primeiro } from "../../db/consultas.js";
import { camada, layerVersion, projeto as tProjeto, user } from "../../db/schema.js";

const Get_a_project: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/projetos/:id", schema_details_project, async (request, reply) => {

        const { id } = request.params;

        const projeto = await primeiro(
            Fastify.db.select({
                id: tProjeto.id,
                titulo: tProjeto.titulo,
                bpm: tProjeto.bpm,
                audio_guia: tProjeto.audio_guia,
                descricao: tProjeto.descricao,
                escala: tProjeto.escala,
                status: tProjeto.status,
                createdAt: tProjeto.createdAt,
                deletedAt: tProjeto.deletedAt,
                autor: autorResumo
            })
                .from(tProjeto)
                .innerJoin(user, eq(user.id, tProjeto.userId))
                .where(eq(tProjeto.id, id))
        );
        if (!projeto || projeto.deletedAt) {
            Fastify.log.error("projeto inexistente");

            return reply.status(404).send({
                status: 'erro',
                mensagem: 'projeto não encontrado ou não existente'
            });
        }

        const camadas = await Fastify.db.select({
            id: camada.id,
            nome_trilha: camada.nome_trilha,
            audio_url: camada.audio_url,
            instrumento_tag: camada.instrumento_tag,
            volume_padrao: camada.volume_padrao,
            delay_offset: camada.delay_offset,
            bpm_original: camada.bpm_original,
            transposicao_semitons: camada.transposicao_semitons,
            esta_aprovada: camada.esta_aprovada,
            createdAt: camada.createdAt,
            autor: { id: user.id, nome_completo: user.nome_completo },
            currentVersion: {
                id: layerVersion.id,
                versionNumber: layerVersion.versionNumber,
                mensagem: layerVersion.mensagem,
                createdAt: layerVersion.createdAt
            },
            totalVersoes: contar(layerVersion, eq(layerVersion.camadaId, camada.id))
        })
            .from(camada)
            .innerJoin(user, eq(user.id, camada.userId))
            .leftJoin(layerVersion, eq(layerVersion.id, camada.currentVersionId))
            .where(and(eq(camada.projetoId, id), isNull(camada.deletedAt)))
            .orderBy(asc(camada.createdAt));

        const meu_papel = await papelNoProjeto(Fastify, { id: projeto.id, userId: projeto.autor.id }, request.user.id);

        const sign = await audioSigner(Fastify.storage, [
            projeto.audio_guia,
            ...camadas.map(c => c.audio_url)
        ]);

        return reply.status(200).send({
            status: 'sucesso',
            mensagem: 'projeto carregado',
            projeto: {
                id: projeto.id,
                titulo: projeto.titulo,
                bpm: projeto.bpm,
                audio_guia: sign(projeto.audio_guia),
                descricao: projeto.descricao,
                escala: projeto.escala,
                status: projeto.status,
                meu_papel,
                createdAt: projeto.createdAt.toISOString(),
                autor: projeto.autor,
                camadas: camadas.map(({ currentVersion, ...c }) => ({
                    ...c,
                    audio_url: sign(c.audio_url),
                    createdAt: c.createdAt.toISOString(),
                    versaoAtual: currentVersion ? {
                        id: currentVersion.id,
                        numero: currentVersion.versionNumber,
                        mensagem: currentVersion.mensagem,
                        criadaEm: currentVersion.createdAt.toISOString()
                    } : null
                }))
            }
        })

    });
}

export { Get_a_project };
