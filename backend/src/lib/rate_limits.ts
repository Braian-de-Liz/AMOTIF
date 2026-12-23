import type { FastifyInstance, FastifyRequest } from "fastify";
import "@fastify/rate-limit";
import { ErroHttp } from "./erros.js";

// Só têm efeito quando o plugin @fastify/rate-limit está registrado (produção).
const limite_autenticacao = {
    rateLimit: { max: 5, timeWindow: '1 minute' }
};

// Rotas logadas que pedem a senha: contadas por usuário, para que trocar (ou forjar) o IP não renda mais tentativas.
const limite_senha = {
    rateLimit: {
        max: 5,
        timeWindow: '1 minute',
        hook: 'preHandler' as const,
        keyGenerator: (request: FastifyRequest) => `senha:${request.user.id}`
    }
};

// Mais folgado que o login: o frontend renova o token automaticamente e há várias abas por IP.
const limite_refresh = {
    rateLimit: { max: 30, timeWindow: '1 minute' }
};

/**
 * Limite de tentativas de login por conta, somado ao limite por IP: segura quem ataca uma conta a partir de vários IPs.
 * É mais alto que o do IP para dificultar que alguém trave o login de outra pessoa.
 */
function limitarTentativasPorConta(Fastify: FastifyInstance, contaDe: (request: FastifyRequest) => string) {
    const conferir = Fastify.hasDecorator('createRateLimit')
        ? Fastify.createRateLimit({ max: 10, timeWindow: '1 minute', keyGenerator: (request) => `conta:${contaDe(request)}` })
        : null;

    return async (request: FastifyRequest) => {
        const resultado = await conferir?.(request);
        if (resultado && !resultado.isAllowed && resultado.isExceeded) {
            throw new ErroHttp(429, 'Muitas tentativas de login. Aguarde um minuto e tente novamente.');
        }
    };
}

export { limite_autenticacao, limite_senha, limite_refresh, limitarTentativasPorConta };
