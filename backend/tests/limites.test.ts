// Limites de tentativas e indisponibilidade do banco, com o rate limit de produção ligado.
import { SQL } from "bun";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import "./helpers/storage_env.js";
import cookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { Plugin_Routes } from "../src/routers/plugin_routes.js";
import { bancoPlugin, criarProjeto, criarUsuario, limparBanco } from "./helpers/banco.js";

let app: FastifyInstance;
let ip = 0;

beforeAll(async () => {
    app = Fastify({ trustProxy: true });
    await app.register(rateLimit, { max: 1000, timeWindow: "1 minute" });
    app.register(fastifyJwt, { secret: "segredo-de-teste" });
    app.register(cookie);
    app.register(import("@fastify/multipart"));
    app.register(bancoPlugin);
    app.decorate("storage", { uploadAudio: async () => ({ fileUrl: "", path: "" }), deleteAudio: async () => {}, signUrls: async () => new Map() });
    app.setErrorHandler(globalErrorHandler);
    app.get("/sem-conexao", async () => { throw new SQL.PostgresError("Failed to connect to 10.0.0.1:5432", { code: "ERR_POSTGRES_CONNECTION_REFUSED" } as never); });
    app.register(Plugin_Routes, { prefix: "/api" });
    await app.ready();
});
afterAll(async () => { await app.close(); });
beforeEach(limparBanco);

// Cada chamada vem de um IP diferente.
const chamar = async (method: "POST" | "PATCH", url: string, payload: object, headers: Record<string, string> = {}) =>
    (await app.inject({ method, url, payload, headers: { "x-forwarded-for": `9.9.0.${++ip}`, ...headers } })).statusCode;

describe("Limites que não dependem do IP", () => {
    it("login: 10 tentativas por conta, sem afetar outras contas", async () => {
        const status: number[] = [];
        for (let i = 0; i < 12; i++) {
            const email = i % 2 ? "ALVO@example.com" : "alvo@example.com";
            status.push(await chamar("POST", "/api/usuario/login", { email, senha: "errada-123" }));
        }
        expect(status).toEqual([...Array(10).fill(401), 429, 429]);
        expect(await chamar("POST", "/api/usuario/login", { email: "outra@example.com", senha: "errada-123" })).toBe(401);
    }, 30_000);

    it("troca de senha: 5 tentativas por usuário", async () => {
        const conta = await criarUsuario({ senha: await Bun.password.hash("senha-correta") });
        const authorization = `Bearer ${app.jwt.sign({ id: conta.id, nome: "x", email: conta.email })}`;
        const status: number[] = [];
        for (let i = 0; i < 6; i++) {
            status.push(await chamar("PATCH", "/api/forgot/password", { senha: "errada-123", nova_senha: "senha-nova-1" }, { authorization }));
        }
        expect(status).toEqual([...Array(5).fill(401), 429]);
    }, 30_000);
});

it("excluir projeto e excluir conta funcionam com o limite ligado", async () => {
    const conta = await criarUsuario({ senha: await Bun.password.hash("senha-correta") });
    const projeto = await criarProjeto(conta.id);
    const headers = { authorization: `Bearer ${app.jwt.sign({ id: conta.id, nome: "x", email: conta.email })}` };
    const excluir = async (url: string) => (await app.inject({ method: "DELETE", url, headers, payload: { senha: "senha-correta" } })).statusCode;

    expect(await excluir(`/api/projetos/${projeto.id}`)).toBeLessThan(300);
    expect(await excluir(`/api/usuario/${conta.id}`)).toBe(202);
});

it("sem conexão com o banco → 503 sem detalhes", async () => {
    const res = await app.inject("/sem-conexao");
    expect(res.statusCode).toBe(503);
    expect(res.body).not.toContain("10.0.0.1");
});
