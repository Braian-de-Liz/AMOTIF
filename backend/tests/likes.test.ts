import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { Create_like } from "../src/routers/likes/like_create.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { USUARIO, bancoPlugin, criarProjeto, criarUsuario, limparBanco } from "./helpers/banco.js";

const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: USUARIO, email: "test@example.com" });
  const outro = await criarUsuario();
  await criarProjeto(outro.id, { id: VALID_UUID });
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(Create_like, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Likes Routes - POST /api/like/:projetoId", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    token = app.jwt.sign({
      id: USUARIO,
      nome: "Test User",
      email: "test@example.com",
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 401 se UUID for inválido e sem token (auth roda antes da validação)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/like/nao-e-uuid",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o projetoId não for UUID", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/like/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(400);
  });
});