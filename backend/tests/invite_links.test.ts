import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import Fastify from "fastify";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { invite_links } from "../src/routers/colaboration/invite_links.js";
import { join_by_link } from "../src/routers/colaboration/join_by_link.js";
import * as t from "../src/db/schema.js";
import type { Db } from "../src/lib/db.js";
import { criarColaborador, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";

const PROJETO_ID = "123e4567-e89b-12d3-a456-426614174000";
const LINK_ID = "223e4567-e89b-12d3-a456-426614174000";
const DONO_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TOKEN_LINK = "token-de-link-valido-123";

const futuro = () => new Date(Date.now() + 24 * 60 * 60 * 1000);

async function semear() {
  await limparBanco();
  await criarUsuario({ id: DONO_ID, nome_completo: "Dono da Banda" });
  await criarUsuario({ id: USER_ID });
  await criarProjeto(DONO_ID, { id: PROJETO_ID, titulo: "Meu Projeto" });
}

async function novoLink(dados: Partial<typeof t.conviteLink.$inferInsert> = {}) {
  await db.insert(t.conviteLink).values({
    id: LINK_ID, projetoId: PROJETO_ID, criadoPorId: DONO_ID, token: TOKEN_LINK, cargo: "guitarrista",
    max_usos: 2, usos: 0, expira_em: futuro(), ...dados,
  });
}

const usosDoLink = async () => (await db.select().from(t.conviteLink))[0].usos;

// Um teste precisa que outra pessoa use o link entre a leitura e a transação.
let antesDaTransacao: (() => Promise<unknown>) | null = null;
const dbComGancho: Db = Object.create(db, {
  transaction: {
    value: async (fn: Parameters<Db["transaction"]>[0]) => {
      await antesDaTransacao?.();
      return db.transaction(fn);
    },
  },
});

const bancoComGancho = fp(async (fastify: FastifyInstance) => {
  fastify.decorate("db", dbComGancho);
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoComGancho);
  app.setErrorHandler(globalErrorHandler);
  app.register(invite_links, { prefix: "/api" });
  app.register(join_by_link, { prefix: "/api" });
  await app.ready();
  return app;
}

beforeEach(semear);

describe("Convite por link - dono", () => {
  let app: FastifyInstance;
  let tokenDono: string;
  let tokenOutro: string;

  beforeAll(async () => {
    app = await buildApp();
    tokenDono = app.jwt.sign({ id: DONO_ID, nome: "Dono", email: "dono@example.com" });
    tokenOutro = app.jwt.sign({ id: USER_ID, nome: "User", email: "user@example.com" });
  });
  afterAll(async () => { await app.close(); });

  it("401 sem autenticação", async () => {
    const res = await app.inject({ method: "POST", url: `/api/colaboration/${PROJETO_ID}/invite-link`, payload: {} });
    expect(res.statusCode).toBe(401);
  });

  it("403 se não for o dono", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/colaboration/${PROJETO_ID}/invite-link`,
      headers: { Authorization: `Bearer ${tokenOutro}` },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
  });

  it("201 cria link com padrões (membro, 10 usos, 7 dias) e token aleatório", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/colaboration/${PROJETO_ID}/invite-link`,
      headers: { Authorization: `Bearer ${tokenDono}` },
      payload: {},
    });
    expect(res.statusCode).toBe(201);
    const { link } = res.json();
    expect(link.cargo).toBe("membro");
    expect(link.max_usos).toBe(10);
    expect(link.token.length).toBeGreaterThanOrEqual(30);
  });

  it("400 se max_usos fora do limite", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/colaboration/${PROJETO_ID}/invite-link`,
      headers: { Authorization: `Bearer ${tokenDono}` },
      payload: { max_usos: 1000 },
    });
    expect(res.statusCode).toBe(400);
  });

  it("lista só links com usos restantes, não expirados e não revogados", async () => {
    await novoLink({ token: "a", max_usos: 5, usos: 5 });
    const vivo = { max_usos: 5, usos: 1 };
    await novoLink({ ...vivo, id: undefined, token: "b" });
    await novoLink({ ...vivo, id: undefined, token: "c", expira_em: new Date(Date.now() - 1000) });
    await novoLink({ ...vivo, id: undefined, token: "d", revogadoEm: new Date() });
    const res = await app.inject({
      method: "GET",
      url: `/api/colaboration/${PROJETO_ID}/invite-links`,
      headers: { Authorization: `Bearer ${tokenDono}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().links.map((l: any) => l.token)).toEqual(["b"]);
  });

  it("revoga link existente e 404 para inexistente", async () => {
    await novoLink();
    const ok = await app.inject({
      method: "DELETE",
      url: `/api/colaboration/${PROJETO_ID}/invite-link/${LINK_ID}`,
      headers: { Authorization: `Bearer ${tokenDono}` },
    });
    expect(ok.statusCode).toBe(200);

    const naoExiste = await app.inject({
      method: "DELETE",
      url: `/api/colaboration/${PROJETO_ID}/invite-link/323e4567-e89b-12d3-a456-426614174000`,
      headers: { Authorization: `Bearer ${tokenDono}` },
    });
    expect(naoExiste.statusCode).toBe(404);
  });
});

describe("Convite por link - entrar", () => {
  let app: FastifyInstance;
  let tokenUser: string;
  let tokenDono: string;

  beforeAll(async () => {
    app = await buildApp();
    tokenUser = app.jwt.sign({ id: USER_ID, nome: "User", email: "user@example.com" });
    tokenDono = app.jwt.sign({ id: DONO_ID, nome: "Dono", email: "dono@example.com" });
  });
  afterAll(async () => { await app.close(); });

  const entrar = (token: string) =>
    app.inject({
      method: "POST",
      url: `/api/invite-link/${TOKEN_LINK}`,
      headers: { Authorization: `Bearer ${token}` },
    });

  it("401 sem autenticação", async () => {
    await novoLink();
    const res = await app.inject({ method: "POST", url: `/api/invite-link/${TOKEN_LINK}` });
    expect(res.statusCode).toBe(401);
  });

  it("preview mostra projeto e cargo", async () => {
    await novoLink();
    const res = await app.inject({
      method: "GET",
      url: `/api/invite-link/${TOKEN_LINK}`,
      headers: { Authorization: `Bearer ${tokenUser}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().projeto.titulo).toBe("Meu Projeto");
    expect(res.json().cargo).toBe("guitarrista");
  });

  it("201 entra como colaborador e consome um uso", async () => {
    await novoLink();
    const res = await entrar(tokenUser);
    expect(res.statusCode).toBe(201);
    expect(res.json().projetoId).toBe(PROJETO_ID);
    expect(await usosDoLink()).toBe(1);
    const [colab] = await db.select().from(t.colaborador);
    expect(colab).toMatchObject({ userId: USER_ID, projetoId: PROJETO_ID, cargo: "guitarrista" });
  });

  it("404 para token inexistente", async () => {
    expect((await entrar(tokenUser)).statusCode).toBe(404);
  });

  it("404 para link revogado", async () => {
    await novoLink({ revogadoEm: new Date() });
    expect((await entrar(tokenUser)).statusCode).toBe(404);
  });

  it("410 para link expirado", async () => {
    await novoLink({ expira_em: new Date(Date.now() - 1000) });
    expect((await entrar(tokenUser)).statusCode).toBe(410);
  });

  it("410 quando atinge o limite de usos", async () => {
    await novoLink({ usos: 2, max_usos: 2 });
    expect((await entrar(tokenUser)).statusCode).toBe(410);
  });

  it("409 se o usuário já for colaborador, sem consumir uso", async () => {
    await novoLink();
    await criarColaborador(PROJETO_ID, USER_ID);
    const res = await entrar(tokenUser);
    expect(res.statusCode).toBe(409);
    expect(await usosDoLink()).toBe(0);
  });

  it("409 se for o dono do projeto", async () => {
    await novoLink();
    expect((await entrar(tokenDono)).statusCode).toBe(409);
  });

  it("410 se o limite for atingido por corrida entre a leitura e o incremento", async () => {
    await novoLink({ usos: 0, max_usos: 1 });
    antesDaTransacao = () => db.update(t.conviteLink).set({ usos: 1 });
    const res = await entrar(tokenUser);
    antesDaTransacao = null;
    expect(await usosDoLink()).toBe(1);
    expect(await db.$count(t.colaborador)).toBe(0);
    expect(res.statusCode).toBe(410);
  });
});
