import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { audioSigner } from "../../lib/signed_urls.js";
import { get_versions_schema, get_version_detail_schema } from "../../schemas/versions/get_versions_schema.js";
import { and, desc, eq, getTableColumns, isNull, lt } from "drizzle-orm";
import { autorResumo, primeiro } from "../../db/consultas.js";
import { camada, layerVersion, projeto, user } from "../../db/schema.js";
import { lerCursorNumero, lerLimite, paginar } from "../../lib/paginacao.js";

const { autorId: _autorId, ...COLUNAS_VERSAO } = getTableColumns(layerVersion);

const get_versions: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/layer/:id/versions", get_versions_schema, async (request, reply) => {
        const { id } = request.params;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorNumero(request.query.cursor);

        const alvo = await primeiro(
            Fastify.db.select({ id: camada.id })
                .from(camada)
                .innerJoin(projeto, eq(projeto.id, camada.projetoId))
                .where(and(eq(camada.id, id), isNull(camada.deletedAt), isNull(projeto.deletedAt)))
        );

        if (!alvo) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Camada não encontrada"
            });
        }

        const versoes = await Fastify.db.select({ ...COLUNAS_VERSAO, autor: autorResumo })
            .from(layerVersion)
            .innerJoin(user, eq(user.id, layerVersion.autorId))
            .where(and(eq(layerVersion.camadaId, id), cursor === undefined ? undefined : lt(layerVersion.versionNumber, cursor)))
            .orderBy(desc(layerVersion.versionNumber))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(versoes, limit, (v) => String(v.versionNumber));

        const sign = await audioSigner(Fastify.storage, itens.map(v => v.audio_url));

        return reply.status(200).send({
            status: "sucesso",
            versoes: itens.map(v => ({ ...v, audio_url: sign(v.audio_url), createdAt: v.createdAt.toISOString() })),
            nextCursor
        });
    });

    Fastify.get("/layer/:id/versions/:versionId", get_version_detail_schema, async (request, reply) => {
        const { id, versionId } = request.params;

        const versao = await primeiro(Fastify.db.select({ ...COLUNAS_VERSAO, autor: autorResumo })
            .from(layerVersion)
            .innerJoin(user, eq(user.id, layerVersion.autorId))
            .innerJoin(camada, eq(camada.id, layerVersion.camadaId))
            .innerJoin(projeto, eq(projeto.id, camada.projetoId))
            .where(and(
                eq(layerVersion.id, versionId),
                eq(layerVersion.camadaId, id),
                isNull(camada.deletedAt),
                isNull(projeto.deletedAt)
            )));

        if (!versao) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Versão não encontrada"
            });
        }

        const sign = await audioSigner(Fastify.storage, [versao.audio_url]);

        return reply.status(200).send({
            status: "sucesso",
            versao: { ...versao, audio_url: sign(versao.audio_url), createdAt: versao.createdAt.toISOString() }
        });
    });
};

export { get_versions };
