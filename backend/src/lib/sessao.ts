import "@fastify/cookie";
import "@fastify/jwt";
import type { FastifyInstance, FastifyReply } from "fastify";
import { secure_state, sameSite_state } from "./config.enviriment.js";

const ACCESS_TOKEN_MAX_AGE = 4 * 60 * 60;
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60;

const OPCOES = { secure: secure_state, httpOnly: true, sameSite: sameSite_state, path: "/" };

interface UsuarioDaSessao {
    id: string;
    nome_completo: string;
    email: string;
}

/** Assina o access token e grava os dois cookies da sessão. */
function abrirSessao(Fastify: FastifyInstance, reply: FastifyReply, usuario: UsuarioDaSessao, refreshToken: string) {
    const token = Fastify.jwt.sign({ id: usuario.id, nome: usuario.nome_completo, email: usuario.email });
    reply.setCookie("token", token, { ...OPCOES, maxAge: ACCESS_TOKEN_MAX_AGE });
    reply.setCookie("refresh_token", refreshToken, { ...OPCOES, maxAge: REFRESH_TOKEN_MAX_AGE });
}

function fecharSessao(reply: FastifyReply) {
    reply.clearCookie("token", OPCOES);
    reply.clearCookie("refresh_token", OPCOES);
}

export { abrirSessao, fecharSessao, REFRESH_TOKEN_MAX_AGE };
