import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_colaborador } from "../../hooks/verificar_colaborador.js";
import { mural_schema } from "../../schemas/projetos/mural.schema.js";
import { primeiroOu404 } from "../../db/consultas.js";
import { muralPost } from "../../db/schema.js";

const mural_project: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_colaborador);

    Fastify.post("/projetos/:id/mural", mural_schema, async (request, reply) => {

        const autorId = request.user.id;
        const { id: projeto_id } = request.params;  
        const { conteudo } = request.body;

        const mural = await primeiroOu404(
            Fastify.db.insert(muralPost).values({ projetoId: projeto_id, autorId, conteudo }).returning()
        );

        return reply.status(201).send({
            status: "success",
            mensagem: "Mural criado com sucesso",
            mural: { ...mural, createdAt: mural.createdAt.toISOString() }
        });
    });
}

export { mural_project };
