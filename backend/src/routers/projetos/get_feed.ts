import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { get_feed_schema } from "../../schemas/projetos/get_explorer.js";
import { audioSigner } from "../../lib/signed_urls.js";
import { and, desc, eq, isNull, not } from "drizzle-orm";
import { autorResumo, depoisDoCursor, existe, igualSemCaixa, instrumentosDoUsuario, totalCamadas, totalColaboradores, totalLikes } from "../../db/consultas.js";
import { camada, projeto, user } from "../../db/schema.js";
import { paginar } from "../../lib/paginacao.js";
import { marcacoesDoUsuario } from "../../services/marcacoes.js";

const LIMITE = 50;

const searth_feed: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/projetos/feed", get_feed_schema, async (request, reply) => {
        const userId = request.user.id;
        const { genero, status, instrumentoFaltante, cursor } = request.query;

        const projetosRaw = await Fastify.db.select({
            id: projeto.id,
            titulo: projeto.titulo,
            genero: projeto.genero,
            bpm: projeto.bpm,
            escala: projeto.escala,
            descricao: projeto.descricao,
            status: projeto.status,
            audio_guia: projeto.audio_guia,
            createdAt: projeto.createdAt,
            autor: { ...autorResumo, instrumentos: instrumentosDoUsuario },
            _count: { likes: totalLikes, camadas: totalCamadas, colaboradores: totalColaboradores }
        })
            .from(projeto)
            .innerJoin(user, eq(user.id, projeto.userId))
            .where(and(
                isNull(projeto.deletedAt),
                genero && eq(projeto.genero, genero),
                status && eq(projeto.status, status),
                // A tag é texto livre: "baixo" e "Baixo" são o mesmo instrumento.
                instrumentoFaltante
                    ? not(existe(camada, and(
                        eq(camada.projetoId, projeto.id),
                        igualSemCaixa(camada.instrumento_tag, instrumentoFaltante),
                        eq(camada.esta_aprovada, true)
                    )))
                    : undefined,
                cursor ? depoisDoCursor(projeto, cursor) : undefined
            ))
            .orderBy(desc(projeto.createdAt), desc(projeto.id))
            .limit(LIMITE + 1);

        const { itens, nextCursor } = paginar(projetosRaw, LIMITE, (p) => p.id);

        const [marcacoes, sign] = await Promise.all([
            marcacoesDoUsuario(Fastify.db, userId, itens.map(p => p.id)),
            // Prévia de áudio no card: o guia precisa sair assinado, como no detalhe do projeto.
            audioSigner(Fastify.storage, itens.map(p => p.audio_guia))
        ]);

        const projetos = itens.map((p) => ({
            ...p,
            audio_guia: sign(p.audio_guia),
            createdAt: p.createdAt.toISOString(),
            ...marcacoes(p.id)
        }));

        return reply.status(200).send({
            status: 'sucesso',
            nextCursor,
            projetos
        });
    });
}

export { searth_feed };