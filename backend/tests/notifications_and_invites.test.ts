import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { read_notification } from "../src/routers/notification/read_notification.js";
import { list_user_invites } from "../src/routers/colaboration/list_user_invites.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { bancoPlugin, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import * as t from "../src/db/schema.js";

const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";
const OTHER_UUID = "223e4567-e89b-12d3-a456-426614174001";

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: VALID_UUID, email: "test@example.com" });
  await criarUsuario({ id: OTHER_UUID, nome_completo: "Outro User" });
  await criarProjeto(OTHER_UUID, { id: VALID_UUID });
  await db.insert(t.notification).values({ id: VALID_UUID, userId: VALID_UUID, tipo: "NEW_LIKE", mensagem: "oi" });
  await db.insert(t.convite).values({
    projetoId: VALID_UUID,
    remetenteId: OTHER_UUID,
    email_destinatario: "test@example.com",
    mensagem: "Venha tocar conosco!",
    expira_em: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(read_notification, { prefix: "/api" });
  app.register(list_user_invites, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Notifications - PATCH /api/notifications/:id/read", () => {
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
    const res = await app.inject({ method: "PATCH", url: `/api/notifications/${VALID_UUID}/read` });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 404 se notificação não existir", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/notifications/${OTHER_UUID}/read`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it("deve retornar 200 ao marcar como lida (happy path)", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/notifications/${VALID_UUID}/read`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("sucesso");
  });
});

describe("Colaboration - GET /api/convites", () => {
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
    const res = await app.inject({ method: "GET", url: "/api/convites" });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 200 com lista de convites (happy path)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/convites",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("sucesso");
    expect(body.convites).toBeArray();
    expect(body.convites.length).toBeGreaterThan(0);
    expect(body.convites[0]).toHaveProperty("projetoTitulo");
    expect(body.convites[0]).toHaveProperty("remetenteNome");
    expect(body.convites[0]).toHaveProperty("cargo");
    expect(body.convites[0]).toHaveProperty("expira_em");
  });
});
