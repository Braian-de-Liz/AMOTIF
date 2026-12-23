// Servidor completo (mesmos plugins de produção) sobre o Postgres em memória.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import "./helpers/storage_env.js";
import fastifyJwt from "@fastify/jwt";
import Fastify, { type FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import * as t from "../src/db/schema.js";
import { hashCPF } from "../src/lib/cpf.js";
import { erroDoBanco, resumoDoErro } from "../src/lib/erros.js";
import { InfraPlugin } from "../src/lib/infra_plugins.js";
import { montarHtmlConvite } from "../src/services/emailService.js";
import { criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";

const FRONT = "https://amotif.onrender.com";
const SENHA = "senha-correta-1";

let app: FastifyInstance;
let baseUrl: string;

beforeAll(async () => {
    app = Fastify();
    await app.register(InfraPlugin, { db });
    await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = `http://127.0.0.1:${(app.server.address() as any).port}`;
});
afterAll(async () => { await app.close(); });
beforeEach(limparBanco);

async function http(method: string, url: string, corpo?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${baseUrl}${url}`, {
        method,
        headers: { ...(corpo === undefined ? {} : { "content-type": "application/json" }), ...headers },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await res.text();
    const cookies = Object.fromEntries(res.headers.getSetCookie().map((c) => c.split(";")[0].split("=") as [string, string]));
    return { status: res.status, headers: res.headers, texto, cookies, json: () => JSON.parse(texto) };
}

const cadastrar = (dados: Record<string, string> = {}) =>
    http("POST", "/api/usuario", { nome_completo: "Maria Teste", email: "maria@example.com", senha: SENHA, cpf: "52998224725", ...dados });
const entrar = (senha = SENHA) => http("POST", "/api/usuario/login", { email: "maria@example.com", senha });
const cookie = (c: Record<string, string>) => ({ cookie: Object.entries(c).map(([k, v]) => `${k}=${v}`).join("; ") });
const renovar = (refresh: string) => http("POST", "/api/usuario/refresh", undefined, cookie({ refresh_token: refresh }));

describe("Cabeçalhos, CORS e origem", () => {
    it("envia os cabeçalhos de segurança", async () => {
        const res = await http("GET", "/");
        expect(res.headers.get("x-content-type-options")).toBe("nosniff");
        expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
        expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    });

    it("CORS libera só as origens conhecidas", async () => {
        const boa = await http("GET", "/", undefined, { origin: FRONT });
        expect(boa.headers.get("access-control-allow-origin")).toBe(FRONT);
        const ruim = await http("GET", "/", undefined, { origin: "https://malicioso.example" });
        expect(ruim.headers.get("access-control-allow-origin")).toBeNull();
    });

    it("site desconhecido não consegue disparar ações com os cookies da vítima", async () => {
        await cadastrar();
        const { cookies } = await entrar();
        const logout = (origin?: string) =>
            http("POST", "/api/usuario/logout", undefined, { ...cookie(cookies), ...(origin ? { origin } : {}) });

        for (const origem of ["https://malicioso.example", "null"]) {
            expect((await logout(origem)).status).toBe(403);
        }
        expect(await db.$count(t.refreshToken)).toBe(1);

        expect((await logout(FRONT)).status).toBe(200);
        expect(await db.$count(t.refreshToken)).toBe(0);
        // Clientes que não são navegador não mandam Origin.
        expect((await logout()).status).toBe(200);
    });

    it("aceita a própria origem da API (botão \"Try it out\" de /docs)", async () => {
        expect((await http("POST", "/api/usuario/logout", undefined, { origin: baseUrl })).status).toBe(200);
    });

    it("a documentação continua abrindo para quem está logado", async () => {
        expect((await http("GET", "/docs/")).status).toBe(401);
        await cadastrar();
        const { cookies } = await entrar();
        const docs = await http("GET", "/docs/", undefined, cookie(cookies));
        expect(docs.status).toBe(200);
        expect(docs.texto).toContain("swagger-ui");
    });
});

describe("Token de acesso", () => {
    it("recusa token emitido para outra aplicação, mesmo com a chave certa", async () => {
        await cadastrar();
        const { cookies } = await entrar();
        expect((await http("GET", "/api/auth/me", undefined, cookie(cookies))).status).toBe(200);

        const [conta] = await db.select().from(t.user);
        const emissor = Fastify();
        await emissor.register(fastifyJwt, { secret: Bun.env.JWT_PASSWORD! });
        const outro = emissor.jwt.sign({ id: conta.id, nome: "x", email: conta.email }, { iss: "amotif-api", aud: "outra-app" });
        expect((await http("GET", "/api/auth/me", undefined, { authorization: `Bearer ${outro}` })).status).toBe(401);
    });
});

describe("CPF", () => {
    it("com e sem máscara é a mesma pessoa", async () => {
        expect((await cadastrar()).status).toBe(201);
        const repetido = await cadastrar({ email: "outra@example.com", cpf: "529.982.247-25" });
        expect(repetido.status).toBe(400);
        expect(await db.$count(t.user)).toBe(1);
    });

    it("reconhece contas antigas indexadas com a máscara", async () => {
        await criarUsuario({ cpf_hash: hashCPF("529.982.247-25") });
        expect((await cadastrar()).status).toBe(400);
    });
});

describe("Sessões e senha", () => {
    it("o banco guarda só o hash do refresh token", async () => {
        await cadastrar();
        const { cookies } = await entrar();
        const [linha] = await db.select().from(t.refreshToken);
        expect(linha.token).toMatch(/^[0-9a-f]{64}$/);
        expect(linha.token).not.toBe(cookies.refresh_token);
    });

    it("trocar a senha derruba as outras sessões e mantém a atual", async () => {
        await cadastrar();
        const outroAparelho = (await entrar()).cookies;
        const atual = (await entrar()).cookies;

        const troca = await http("PATCH", "/api/forgot/password", { senha: SENHA, nova_senha: "senha-nova-123" }, cookie(atual));
        expect(troca.status).toBe(200);

        expect((await renovar(outroAparelho.refresh_token)).status).toBe(401);
        expect((await renovar(atual.refresh_token)).status).toBe(401);
        expect((await renovar(troca.cookies.refresh_token)).status).toBe(200);
        expect((await entrar()).status).toBe(401);
        expect((await entrar("senha-nova-123")).status).toBe(200);
    });

    it("senha atual errada não troca nada", async () => {
        await cadastrar();
        const { cookies } = await entrar();
        const res = await http("PATCH", "/api/forgot/password", { senha: "senha-errada", nova_senha: "senha-nova-123" }, cookie(cookies));
        expect(res.status).toBe(401);
        expect((await renovar(cookies.refresh_token)).status).toBe(200);
    });

    it("hash antigo (4 MiB) entra e é refeito com os parâmetros novos", async () => {
        const antigo = await Bun.password.hash(SENHA, { algorithm: "argon2id", memoryCost: 4096, timeCost: 2 });
        await criarUsuario({ email: "maria@example.com", senha: antigo });

        expect((await entrar()).status).toBe(200);
        const [conta] = await db.select().from(t.user);
        expect(conta.senha).toContain("m=19456,t=2");
        expect((await entrar()).status).toBe(200);
        expect((await db.select().from(t.user))[0].senha).toBe(conta.senha);
    });

    it("e-mail inexistente e senha errada dão a mesma resposta", async () => {
        const inexistente = await entrar();
        await cadastrar();
        const errada = await entrar("senha-errada-1");
        expect(inexistente.status).toBe(401);
        expect(errada.status).toBe(401);
        expect(inexistente.texto).toBe(errada.texto);
    });
});

describe("Erros do banco não vazam", () => {
    const provocar = (dados: Partial<typeof t.user.$inferInsert>) => criarUsuario(dados).then(() => null, (e: unknown) => e);

    it("o resumo para log não contém consulta nem valores", async () => {
        await criarUsuario({ email: "segredo@example.com" });
        const err = await provocar({ email: "segredo@example.com", senha: "hash-secreto" });
        expect(String((err as Error).message)).toContain("hash-secreto"); // é por isso que o resumo existe
        expect(erroDoBanco(err)?.codigo).toBe("23505");
        const resumo = resumoDoErro(err);
        expect(resumo).toContain("User_email_key");
        expect(resumo).not.toContain("segredo");
        expect(resumo).not.toContain("hash-secreto");
    });

    it("a resposta HTTP também não", async () => {
        const isolado = Fastify();
        const { globalErrorHandler } = await import("../src/lib/global_Error.js");
        isolado.setErrorHandler(globalErrorHandler);
        await criarUsuario({ email: "segredo@example.com" });
        isolado.get("/duplicado", async () => { throw await provocar({ email: "segredo@example.com" }); });
        isolado.get("/sql-invalido", async () => db.execute("select segredo from tabela_inexistente"));
        isolado.get("/sem-banco", async () => { throw Object.assign(new Error("connect 10.0.0.1:5432"), { code: "ECONNREFUSED" }); });

        const duplicado = await isolado.inject("/duplicado");
        expect(duplicado.statusCode).toBe(409);
        const invalido = await isolado.inject("/sql-invalido");
        expect(invalido.statusCode).toBe(500);
        const semBanco = await isolado.inject("/sem-banco");
        expect(semBanco.statusCode).toBe(500);
        for (const res of [duplicado, invalido, semBanco]) expect(res.body).not.toMatch(/segredo|select|insert|10\.0\.0\.1/i);
        await isolado.close();
    });
});

describe("E-mail de convite", () => {
    it("escapa tudo que o usuário digitou", () => {
        const ataque = `<a href="https://malicioso.example">clique</a>`;
        const html = montarHtmlConvite({
            emailDestinatario: "x@example.com", nomeRemetente: ataque, tituloProjeto: ataque, cargo: ataque, mensagem: ataque,
            tokenConvite: "t", projetoId: "p",
        });
        expect(html).not.toContain("<a ");
        expect(html.match(/&lt;a href=&quot;/g)).toHaveLength(4);
    });
});

describe("Limites de entrada", () => {
    it("senha gigante é recusada antes do Argon2", async () => {
        expect((await entrar("x".repeat(200_000))).status).toBe(400);
    });

    it("cursor inválido → 400, não 500", async () => {
        await cadastrar();
        const { cookies } = await entrar();
        const [conta] = await db.select().from(t.user);
        await criarProjeto(conta.id);
        const res = await http("GET", `/api/projetos/${conta.id}/get?cursor=abc`, undefined, cookie(cookies));
        expect(res.status).toBe(400);
        expect(await db.$count(t.projeto, eq(t.projeto.userId, conta.id))).toBe(1);
    });
});
