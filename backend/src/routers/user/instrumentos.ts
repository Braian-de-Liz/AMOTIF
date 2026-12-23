import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_permissao } from "../../hooks/verificar_permissao.js";
import { instrumentos_schema } from "../../schemas/user_schema/instrumentos_schema.js";
import { eq } from "drizzle-orm";
import { primeiroOu404 } from "../../db/consultas.js";
import { user } from "../../db/schema.js";

const Patch_Instrumentos: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_permissao)

    Fastify.patch("/usuario/:id/instrumentos", instrumentos_schema, async (request, reply) => {

        const { id } = request.params;
        const { instrumentos } = request.body;

        await primeiroOu404(
            Fastify.db.update(user).set({ instrumentos }).where(eq(user.id, id)).returning({ id: user.id })
        );

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Instrumentos atualizados!"
        });

    });
}

export { Patch_Instrumentos };
