import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { criar_sugestao } from "../src/routers/sugestoes/criar_sugestao.js";
import { listar_sugestoes } from "../src/routers/sugestoes/listar_sugestoes.js";
import { atualizar_sugestao } from "../src/routers/sugestoes/atualizar_sugestao.js";
import { deletar_sugestao } from "../src/routers/sugestoes/deletar_sugestao.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { bancoPlugin, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import * as t from "../src/db/schema.js";

const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";
const OTHER_UUID = "223e4567-e89b-12d3-a456-426614174001";

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: VALID_UUID, email: "test@example.com" });
  await criarProjeto(VALID_UUID, { id: VALID_UUID });
  await db.insert(t.sugestao).values({
    id: VALID_UUID, titulo: "Sugestão de melhoria", descricao: "Adicionar mais reverb na guitarra",
    projetoId: VALID_UUID, autorId: VALID_UUID,
  });
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(criar_sugestao, { prefix: "/api" });
  app.register(listar_sugestoes, { prefix: "/api" });
  app.register(atualizar_sugestao, { prefix: "/api" });
  app.register(deletar_sugestao, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Sugestões - POST /api/projetos/:id/sugestoes", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    token = app.jwt.sign({ id: VALID_UUID, nome: "Test User", email: "test@example.com" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 401 sem token", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/projetos/${VALID_UUID}/sugestoes`,
      payload: { titulo: "Teste", descricao: "Descrição" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se titulo estiver ausente", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/projetos/${VALID_UUID}/sugestoes`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { descricao: "Sem titulo" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("deve retornar 404 se projeto não existir", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/projetos/${OTHER_UUID}/sugestoes`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { titulo: "Teste", descricao: "Descrição" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("deve retornar 201 ao criar sugestão (happy path)", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/projetos/${VALID_UUID}/sugestoes`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { titulo: "Melhorar mix", descricao: "Aumentar grave do baixo" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe("success");
    expect(body.sugestao).toHaveProperty("id");
    expect(body.sugestao.titulo).toBe("Melhorar mix");
    expect(body.sugestao.status).toBe("ABERTA");
    expect(body.sugestao.autor).toHaveProperty("nome_completo");
  });
});

describe("Sugestões - GET /api/projetos/:id/sugestoes", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    token = app.jwt.sign({ id: VALID_UUID, nome: "Test User", email: "test@example.com" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 401 sem token", async () => {
    const res = await app.inject({ method: "GET", url: `/api/projetos/${VALID_UUID}/sugestoes` });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 404 se projeto não existir", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/projetos/${OTHER_UUID}/sugestoes`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it("deve retornar 200 com lista de sugestões (happy path)", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/projetos/${VALID_UUID}/sugestoes`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("success");
    expect(body.sugestoes).toBeArray();
    expect(body.sugestoes.length).toBeGreaterThan(0);
    expect(body.sugestoes[0]).toHaveProperty("titulo");
    expect(body.sugestoes[0]).toHaveProperty("autor");
  });
});

describe("Sugestões - PATCH /api/sugestoes/:id", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    token = app.jwt.sign({ id: VALID_UUID, nome: "Test User", email: "test@example.com" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 401 sem token", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/sugestoes/${VALID_UUID}`,
      payload: { status: "RESOLVIDA" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 404 se sugestão não existir", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/sugestoes/${OTHER_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { status: "RESOLVIDA" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("deve retornar 200 ao atualizar status (happy path)", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/sugestoes/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { status: "RESOLVIDA" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("success");
    expect(body.sugestao.status).toBe("RESOLVIDA");
  });
});

describe("Sugestões - DELETE /api/sugestoes/:id", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    token = app.jwt.sign({ id: VALID_UUID, nome: "Test User", email: "test@example.com" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 401 sem token", async () => {
    const res = await app.inject({ method: "DELETE", url: `/api/sugestoes/${VALID_UUID}` });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 404 se sugestão não existir", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/sugestoes/${OTHER_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it("deve retornar 403 se usuário não for autor nem dono do projeto", async () => {
    await criarUsuario({ id: OTHER_UUID });
    const projeto = await criarProjeto(OTHER_UUID);
    await db.insert(t.sugestao).values({
      id: OTHER_UUID, titulo: "Alheia", descricao: "De outra pessoa", projetoId: projeto.id, autorId: OTHER_UUID,
    });

    const otherToken = app.jwt.sign({ id: VALID_UUID, nome: "Outro", email: "outro@test.com" });
    const res = await app.inject({
      method: "DELETE",
      url: `/api/sugestoes/${OTHER_UUID}`,
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it("deve retornar 200 ao deletar sugestão (happy path - autor)", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/sugestoes/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("success");
    expect(body.mensagem).toContain("deletada");
  });
});
