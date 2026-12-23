import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_permissao } from "../../hooks/verificar_permissao.js";
import { schema_bio } from "../../schemas/user_schema/bio_schema.js";
import { eq } from "drizzle-orm";
import { primeiroOu404 } from "../../db/consultas.js";
import { user } from "../../db/schema.js";

const Patch_bio: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_permissao);

    Fastify.patch("/usuario_bio/:id", schema_bio, async (request, reply) => {

        const { id } = request.params;
        const { bio } = request.body

        await primeiroOu404(
            Fastify.db.update(user).set({ bio }).where(eq(user.id, id)).returning({ id: user.id })
        );

        Fastify.log.info("bio do usuário alterada com sucesso")
        return reply.status(200).send({
            status: 'sucesso',
            mensagem: 'bio adicionada'
        });

    });
}

export { Patch_bio };
