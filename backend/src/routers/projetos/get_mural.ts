import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_colaborador } from "../../hooks/verificar_colaborador.js";
import { get_mural_schema } from "../../schemas/projetos/get_mural.schema.js";
import { and, desc, eq } from "drizzle-orm";
import { autorResumo, depoisDoCursor } from "../../db/consultas.js";
import { muralPost, user } from "../../db/schema.js";
import { paginar } from "../../lib/paginacao.js";

const get_mural: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_colaborador);

    Fastify.get('/mural/:id', get_mural_schema, async (request, reply) => {

        const { id: projeto_id } = request.params;
        const { limite = 50, cursor } = request.query ?? {};

        const mural = await Fastify.db.select({
            id: muralPost.id,
            conteudo: muralPost.conteudo,
            projetoId: muralPost.projetoId,
            createdAt: muralPost.createdAt,
            autor: autorResumo
        })
            .from(muralPost)
            .innerJoin(user, eq(user.id, muralPost.autorId))
            .where(and(eq(muralPost.projetoId, projeto_id), cursor ? depoisDoCursor(muralPost, cursor) : undefined))
            .orderBy(desc(muralPost.createdAt), desc(muralPost.id))
            .limit(limite + 1);

        const { itens, nextCursor } = paginar(mural, limite, (post) => post.id);

        return reply.status(200).send({
            status: "success",
            mensagem: "Mural encontrado",
            nextCursor,
            mural: itens.map(({ id, conteudo, projetoId, autor, createdAt }) => ({
                id,
                conteudo,
                projetoId,
                autor,
                criado_em: createdAt.toISOString()
            }))
        });

    });

}

export { get_mural };
