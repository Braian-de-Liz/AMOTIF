import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { get_notifications } from "../src/routers/notification/get_notifications.js";
import { read_all_notifications } from "../src/routers/notification/read_all.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { USUARIO, bancoPlugin, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import * as t from "../src/db/schema.js";

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: USUARIO, email: "test@example.com" });
  for (const mensagem of ["um", "dois"]) {
    await db.insert(t.notification).values({ userId: USUARIO, tipo: "NEW_LIKE", mensagem });
  }
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(get_notifications, { prefix: "/api" });
  app.register(read_all_notifications, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Notifications Routes - GET /api/notifications", () => {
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

  it("deve retornar 401 se não houver token", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/notifications",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 200 com lista de notificações", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/notifications",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty("status", "sucesso");
    expect(body.notificacoes).toHaveLength(2);
  });
});

describe("Notifications Routes - PATCH /api/notifications/read-all", () => {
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

  it("deve retornar 401 se não houver token", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/notifications/read-all",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 200 ao marcar todas como lidas", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/notifications/read-all",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty("status", "sucesso");
    expect(body.atualizadas).toBe(2);
  });
});