import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { get_me_schema } from "../../schemas/user_schema/get_me.schema.js"
import { eq } from "drizzle-orm";
import { instrumentosDoUsuario, primeiro, totalSeguidores, totalSeguindo } from "../../db/consultas.js";
import { user } from "../../db/schema.js";

const Get_me: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/auth/me", get_me_schema, async (request, reply) => {
        const userId = request.user.id;

        const check_user = await primeiro(
            Fastify.db.select({
                id: user.id,
                nome_completo: user.nome_completo,
                email: user.email,
                bio: user.bio,
                instrumentos: instrumentosDoUsuario,
                avatar_url: user.avatar_url,
                _count: { seguidores: totalSeguidores, seguindo: totalSeguindo }
            })
                .from(user)
                .where(eq(user.id, userId))
        );

        if (!check_user) {
            return reply.status(404).send({
                status: 'erro',
                mensagem: 'Usuário não encontrado'
            });
        }

        return reply.status(200).send({
            status: 'sucesso',
            usuario: check_user
        });
    });
};

export { Get_me };