import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { audioUrlFor } from "./helpers/storage_env.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { create_Layer } from "../src/routers/layers/create_layer.js";
import { delete_layer } from "../src/routers/layers/delete_layer.js";
import { update_layer } from "../src/routers/layers/update_layers.js";
import { patch_layer_status } from "../src/routers/layers/autorizar_layer.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { USUARIO, bancoPlugin, criarCamada, criarProjeto, criarUsuario, limparBanco } from "./helpers/banco.js";

const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";

const storageFalso = fp(async (fastify: FastifyInstance) => {
  fastify.decorate("storage", {
    uploadAudio: async () => ({ fileUrl: "https://example.com/audio.mp3", path: "test/file.mp3" }),
    deleteAudio: async () => {},
    signUrls: async (urls: string[]) => new Map(urls.map(u => [u, u])),
  });
});

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: USUARIO, email: "test@example.com" });
  await criarProjeto(USUARIO, { id: VALID_UUID });
  await criarCamada(VALID_UUID, USUARIO, { id: VALID_UUID, audio_url: audioUrlFor(USUARIO) });
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.register(storageFalso);
  app.setErrorHandler(globalErrorHandler);

  app.register(create_Layer, { prefix: "/api" });
  app.register(delete_layer, { prefix: "/api" });
  app.register(update_layer, { prefix: "/api" });
  app.register(patch_layer_status, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Layers Routes - POST /api/layer/:projetoId", () => {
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
      url: "/api/layer/nao-e-uuid",
      payload: {
        nome_trilha: "Guitarra Solo",
        audio_url: audioUrlFor(USUARIO),
        instrumento_tag: "Guitarra",
        delay_offset: 0,
        volume_padrao: 1.0,
      },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se audio_url for inválido", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/layer/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        nome_trilha: "Guitarra Solo",
        audio_url: "nao_e_url",
        instrumento_tag: "Guitarra",
        delay_offset: 0,
        volume_padrao: 1.0,
      },
    });

    expect(res.statusCode).toBe(400);
  });

  it("deve retornar 400 se instrumento_tag estiver ausente", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/layer/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        nome_trilha: "Guitarra Solo",
        audio_url: audioUrlFor(USUARIO),
        delay_offset: 0,
        volume_padrao: 1.0,
      },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Layers Routes - DELETE /api/layer/:id", () => {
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
      method: "DELETE",
      url: "/api/layer/nao-e-uuid",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o ID não for UUID", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/api/layer/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Layers Routes - PUT /api/layer/:id", () => {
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
      method: "PUT",
      url: "/api/layer/nao-e-uuid",
      payload: { nome_trilha: "Novo Nome" },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o ID não for UUID", async () => {
    const res = await app.inject({
      method: "PUT",
      url: "/api/layer/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
      payload: { nome_trilha: "Novo Nome" },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Layers Routes - PATCH /api/layer/:layerId/status", () => {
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
      method: "PATCH",
      url: "/api/layer/nao-e-uuid/status",
      payload: { aprovada: true },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se aprovada não for boolean", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/layer/${VALID_UUID}/status`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { aprovada: "sim" },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Layers Routes - Happy Paths", () => {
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

  it("deve retornar 201 ao criar layer com dados válidos", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/layer/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        nome_trilha: "Guitarra Solo",
        audio_url: audioUrlFor(USUARIO),
        instrumento_tag: "Guitarra",
        delay_offset: 0,
        volume_padrao: 1.0,
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe("sucesso");
    expect(body).toHaveProperty("camada");
    expect(body.camada).toHaveProperty("id");
    expect(body.camada.nome_trilha).toBe("Guitarra Solo");
    expect(body.camada.instrumento_tag).toBe("Guitarra");
  });
});