import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { user } from "../../db/schema.js";
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { limite_senha } from "../../lib/rate_limits.js";
import { conferirSenha, gerarHash } from "../../lib/senha.js";
import { abrirSessao } from "../../lib/sessao.js";
import { recupere_senha_schema } from '../../schemas/user_schema/forgot_password.schema.js'
import { deleteRefreshTokensByUser, generateRefreshToken } from "../../services/refreshToken.js";

const Recuperar_senha: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.patch("/forgot/password", { ...recupere_senha_schema, config: limite_senha }, async (request, reply) => {
        const { senha, nova_senha } = request.body;
        const userId = request.user.id;

        const conta = await primeiro(Fastify.db.select().from(user).where(eq(user.id, userId)));

        if (!conta) {
            return reply.status(404).send({
                status: 'erro',
                mensagem: "Usuário não encontrado."
            });
        }

        if (!await conferirSenha(senha, conta.senha)) {
            return reply.status(401).send({
                status: 'erro',
                mensagem: "Senha atual incorreta."
            });
        }

        const novoHash = await gerarHash(nova_senha);

        // Quem trocou a senha por suspeitar de invasão espera derrubar os outros aparelhos; só esta sessão continua.
        const refreshToken = await Fastify.db.transaction(async (tx) => {
            await tx.update(user).set({ senha: novoHash }).where(eq(user.id, userId));
            await deleteRefreshTokensByUser(tx, userId);
            return generateRefreshToken(tx, userId);
        });

        abrirSessao(Fastify, reply, conta, refreshToken);

        return reply.status(200).send({
            status: 'sucesso',
            mensagem: 'senha alterada com sucesso'
        });
    })
}

export { Recuperar_senha };
