import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { get_user_with_counts_schema } from "../../schemas/user_schema/get_user_with_counts_schema.js";
import { eq } from "drizzle-orm";
import { instrumentosDoUsuario, primeiro, seguidoPor, totalSeguidores, totalSeguindo } from "../../db/consultas.js";
import { user } from "../../db/schema.js";

const Get_user_with_counts: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/usuario/:id/completo", get_user_with_counts_schema, async (request, reply) => {

        const { id } = request.params;
        const usuarioLogadoId = request.user.id;

        const check_user = await primeiro(
            Fastify.db.select({
                id: user.id,
                nome_completo: user.nome_completo,
                email: user.email,
                bio: user.bio,
                instrumentos: instrumentosDoUsuario,
                avatar_url: user.avatar_url,
                createdAt: user.createdAt,
                _count: { seguidores: totalSeguidores, seguindo: totalSeguindo },
                // Ninguém segue a si mesmo, então no próprio perfil é sempre false.
                isFollowing: seguidoPor(usuarioLogadoId)
            })
                .from(user)
                .where(eq(user.id, id))
        );

        if (!check_user) {
            Fastify.log.error("usuário não encontrado");

            return reply.status(404).send({
                status: 'erro',
                mensagem: 'usuário não encontrado'
            });
        }

        const { email, ...userData } = check_user;

        return reply.status(200).send({
            status: 'sucesso',
            usuario: {
                ...userData,
                // E-mail é dado pessoal: só é retornado para o próprio usuário.
                ...(usuarioLogadoId === id ? { email } : {}),
                createdAt: check_user.createdAt.toISOString()
            }
        });

    });
}

export { Get_user_with_counts };
