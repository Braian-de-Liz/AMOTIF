import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { user } from "../../db/schema.js";
import { ErroHttp } from "../../lib/erros.js";
import { emailIgual, normalizarEmail } from '../../lib/normalizar_email.js';
import { limitarTentativasPorConta, limite_autenticacao } from "../../lib/rate_limits.js";
import { conferirSenha, gerarHash, hashDesatualizado, simularConferencia } from "../../lib/senha.js";
import { abrirSessao } from "../../lib/sessao.js";
import { schema_login } from "../../schemas/user_schema/schema_login.js";
import { generateRefreshToken } from '../../services/refreshToken.js';

const CREDENCIAIS_INVALIDAS = 'E-mail ou senha inválidos';

const login_user: FastifyPluginAsyncTypebox = async (Fastify) => {
    const limitarConta = limitarTentativasPorConta(Fastify, (request) => normalizarEmail((request.body as { email: string }).email));

    Fastify.post("/usuario/login", { ...schema_login, config: limite_autenticacao }, async (request, reply) => {

        const { email, senha } = request.body;
        await limitarConta(request);

        const conta = await primeiro(
            Fastify.db.select().from(user).where(emailIgual(user.email, email)).orderBy(user.createdAt).limit(1)
        );

        if (!conta) {
            await simularConferencia(senha);
            throw new ErroHttp(401, CREDENCIAIS_INVALIDAS);
        }

        if (!await conferirSenha(senha, conta.senha)) {
            throw new ErroHttp(401, CREDENCIAIS_INVALIDAS);
        }

        if (hashDesatualizado(conta.senha)) {
            await Fastify.db.update(user).set({ senha: await gerarHash(senha) }).where(eq(user.id, conta.id));
        }

        abrirSessao(Fastify, reply, conta, await generateRefreshToken(Fastify.db, conta.id));

        return reply.status(200).send({
            status: "sucesso",
            usuario: {
                id: conta.id,
                nome: conta.nome_completo,
                email: conta.email
            }
        });
    });
}

export { login_user };
