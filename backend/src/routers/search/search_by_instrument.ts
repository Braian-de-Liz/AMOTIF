import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { search_instrumento } from "../../schemas/search/search_by_instrument_schema.js";
import { and, arrayContains, desc, eq } from "drizzle-orm";
import { contar, contem, instrumentosDoUsuario, seguidoPor, totalSeguidores } from "../../db/consultas.js";
import { projeto, user } from "../../db/schema.js";

const search_user_by_instruments: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/search/user", search_instrumento, async (request, reply) => {

        const { instrumento, query, limite, pagina } = request.query;
        const usuarioLogadoId = request.user.id;

        const take = Math.min(Math.max(Math.trunc(limite || 20), 1), 100);
        const paginaAtual = Math.min(Math.max(Math.trunc(pagina || 1), 1), 10_000);

        if (!instrumento && !query) {
            return reply.status(400).send({
                status: "erro",
                mensagem: "Informe um instrumento ou nome para buscar."
            });
        }

        const resultados = await Fastify.db.select({
            id: user.id,
            nome_completo: user.nome_completo,
            avatar_url: user.avatar_url,
            instrumentos: instrumentosDoUsuario,
            bio: user.bio,
            _count: { seguidores: totalSeguidores, projetos_criados: contar(projeto, eq(projeto.userId, user.id)) },
            isFollowing: seguidoPor(usuarioLogadoId)
        })
            .from(user)
            .where(and(
                instrumento ? arrayContains(user.instrumentos, [instrumento]) : undefined,
                query ? contem(user.nome_completo, query) : undefined
            ))
            .orderBy(desc(user.createdAt))
            .limit(take)
            .offset((paginaAtual - 1) * take);

        return reply.status(200).send({
            status: "sucesso",
            resultados
        });

    });

}

export { search_user_by_instruments };
