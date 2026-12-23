import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { schema_refresh } from '../../schemas/user_schema/schema_refresh.js';
import { rotateRefreshToken } from '../../services/refreshToken.js';
import { abrirSessao, fecharSessao } from '../../lib/sessao.js';
import { limite_refresh } from '../../lib/rate_limits.js';

const refresh_token: FastifyPluginAsyncTypebox = async (Fastify) => {

    Fastify.post("/usuario/refresh", { ...schema_refresh, config: limite_refresh }, async (request, reply) => {

        const refreshToken = request.cookies?.refresh_token;

        if (!refreshToken) {
            return reply.status(401).send({
                status: "erro",
                mensagem: "Refresh token não fornecido"
            });
        }

        const result = await rotateRefreshToken(Fastify.db, refreshToken);

        if (result.kind === 'concurrent') {
            // Outra requisição (ex.: outra aba) acabou de rotacionar este token e vai definir os cookies novos.
            // Não limpamos os cookies aqui para não sobrescrever os que o vencedor da corrida enviou.
            return reply.status(409).send({
                status: "erro",
                mensagem: "Renovação já em andamento"
            });
        }

        if (result.kind === 'invalid') {
            fecharSessao(reply);

            return reply.status(401).send({
                status: "erro",
                mensagem: "Refresh token inválido ou expirado"
            });
        }

        abrirSessao(Fastify, reply, result.user, result.token);

        return reply.status(200).send({
            status: "sucesso",
            usuario: {
                id: result.user.id,
                nome: result.user.nome_completo,
                email: result.user.email
            }
        });
    });
}

export { refresh_token };
