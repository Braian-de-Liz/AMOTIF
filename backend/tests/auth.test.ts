import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import cookie from "@fastify/cookie";
import type { FastifyInstance } from "fastify";
import { refresh_token } from "../src/routers/user/refresh.js";
import { logout_user } from "../src/routers/user/logout.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { bancoPlugin, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import * as t from "../src/db/schema.js";
import { generateRefreshToken, hashRefreshToken } from "../src/services/refreshToken.js";

const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";

const TOKEN = "valid-refresh-token";

/** Deixa só um refresh token no banco, no estado pedido, mais uma segunda sessão do mesmo usuário. */
async function prepararTokens(estado: { used?: boolean; usedAt?: Date | null } = {}) {
  await limparBanco();
  await criarUsuario({ id: VALID_UUID, email: "test@example.com" });
  await db.insert(t.refreshToken).values({
    token: hashRefreshToken(TOKEN),
    userId: VALID_UUID,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ...estado,
  });
  await generateRefreshToken(db, VALID_UUID);
}

const contarTokens = () => db.$count(t.refreshToken);

beforeAll(async () => {
  await prepararTokens();
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(cookie);
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(refresh_token, { prefix: "/api" });
  app.register(logout_user, { prefix: "/api" });

  await app.ready();
  return app;
}

function cookieHeader(name: string, value: string): string {
  return `${name}=${value}`;
}

describe("Auth - POST /api/usuario/refresh", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 401 se refresh_token não estiver no cookie", async () => {
    const res = await app.inject({ method: "POST", url: "/api/usuario/refresh" });
    expect(res.statusCode).toBe(401);
    const body = res.json();
    expect(body.mensagem).toContain("não fornecido");
  });

  it("deve retornar 401 se refresh_token for inválido", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/usuario/refresh",
      headers: { cookie: cookieHeader("refresh_token", "token-invalido") },
    });
    expect(res.statusCode).toBe(401);
    const body = res.json();
    expect(body.mensagem).toContain("inválido ou expirado");
  });

  it("deve retornar 200 com novo access token (happy path)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/usuario/refresh",
      headers: { cookie: cookieHeader("refresh_token", "valid-refresh-token") },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("sucesso");
    expect(body.usuario).toHaveProperty("id");
    expect(body.usuario).toHaveProperty("nome");
    expect(body.usuario).toHaveProperty("email");
  });

  describe("rotação e reuso", () => {
    const refreshComToken = () => app.inject({
      method: "POST",
      url: "/api/usuario/refresh",
      headers: { cookie: cookieHeader("refresh_token", "valid-refresh-token") },
    });

    beforeEach(() => prepararTokens());

    it("grava só o hash do token novo e marca o antigo como usado", async () => {
      const res = await refreshComToken();
      expect(res.statusCode).toBe(200);

      const cookies = [res.headers["set-cookie"]].flat().join(";");
      const novo = /refresh_token=([^;]+)/.exec(cookies)![1];
      const linhas = await db.select().from(t.refreshToken);
      expect(linhas).toHaveLength(3);
      expect(linhas.some((l) => l.token === novo)).toBe(false);
      expect(linhas.some((l) => l.token === hashRefreshToken(novo))).toBe(true);
      expect(linhas.find((l) => l.token === hashRefreshToken(TOKEN))!.used).toBe(true);
    });

    it("o hash gravado no banco não serve como token", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/usuario/refresh",
        headers: { cookie: cookieHeader("refresh_token", hashRefreshToken(TOKEN)) },
      });
      expect(res.statusCode).toBe(401);
    });

    it("token já usado há poucos segundos (outra aba) → 409 sem derrubar sessões", async () => {
      await prepararTokens({ used: true, usedAt: new Date(Date.now() - 2_000) });
      const res = await refreshComToken();
      expect(res.statusCode).toBe(409);
      expect(res.headers["set-cookie"]).toBeUndefined();
      expect(await contarTokens()).toBe(2);
    });

    it("token já usado fora da janela (reuso) → 401 e apaga todas as sessões do usuário", async () => {
      await prepararTokens({ used: true, usedAt: new Date(Date.now() - 60_000) });
      const res = await refreshComToken();
      expect(res.statusCode).toBe(401);
      expect(await contarTokens()).toBe(0);
    });
  });
});

describe("Auth - POST /api/usuario/logout", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    await prepararTokens();
    app = await buildApp();
    token = app.jwt.sign({ id: VALID_UUID, nome: "Test User", email: "test@example.com" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("deve retornar 200 ao fazer logout com refresh_token (happy path)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/usuario/logout",
      headers: {
        Authorization: `Bearer ${token}`,
        cookie: cookieHeader("refresh_token", "valid-refresh-token"),
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("sucesso");
    expect(body.mensagem).toContain("Logout");
    // Só a sessão deste cookie é encerrada.
    expect(await contarTokens()).toBe(1);
  });

  it("deve retornar 200 mesmo sem refresh_token no cookie", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/usuario/logout",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
  });
});
