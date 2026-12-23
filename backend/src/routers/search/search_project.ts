import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { search_project_schema } from "../../schemas/search/search_project.schema.js";
import { and, between, desc, eq, isNull, or } from "drizzle-orm";
import { contem, igualSemCaixa, totalCamadas, totalColaboradores } from "../../db/consultas.js";
import { projeto, user } from "../../db/schema.js";
import { marcacoesDoUsuario } from "../../services/marcacoes.js";

const search_project: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/search/projects", search_project_schema, async (request, reply) => {
        const userId = request.user.id;
        const { query, escala, bpm_min, bpm_max, genero } = request.query;

        const projetosRaw = await Fastify.db.select({
            id: projeto.id,
            titulo: projeto.titulo,
            bpm: projeto.bpm,
            genero: projeto.genero,
            escala: projeto.escala,
            descricao: projeto.descricao,
            createdAt: projeto.createdAt,
            autor: { nome_completo: user.nome_completo, avatar_url: user.avatar_url },
            _count: { camadas: totalCamadas, colaboradores: totalColaboradores }
        })
            .from(projeto)
            .innerJoin(user, eq(user.id, projeto.userId))
            .where(and(
                isNull(projeto.deletedAt),
                query ? or(contem(projeto.titulo, query), contem(projeto.descricao, query)) : undefined,
                genero && eq(projeto.genero, genero),
                escala ? igualSemCaixa(projeto.escala, escala) : undefined,
                between(projeto.bpm, Math.floor(bpm_min || 0), Math.ceil(bpm_max || 999))
            ))
            .orderBy(desc(projeto.createdAt))
            .limit(30);

        const marcacoes = await marcacoesDoUsuario(Fastify.db, userId, projetosRaw.map((p) => p.id));

        const projetos = projetosRaw.map((p) => ({
            ...p,
            createdAt: p.createdAt.toISOString(),
            ...marcacoes(p.id)
        }));

        return reply.status(200).send({
            status: "sucesso",
            resultados: projetos
        });

    });
}

export { search_project };
