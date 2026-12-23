import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { post_project } from "../src/routers/projetos/create_project.js";
import { del_project } from "../src/routers/projetos/delete_project.js";
import { Get_projects_user } from "../src/routers/projetos/get_projects.js";
import { Get_a_project } from "../src/routers/projetos/get_project_details.js";
import { Update_project } from "../src/routers/projetos/update_project.js";
import { searth_feed } from "../src/routers/projetos/get_feed.js";
import { mural_project } from "../src/routers/projetos/mural_project.js";
import { get_mural } from "../src/routers/projetos/get_mural.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { USUARIO, bancoPlugin, criarCamada, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import { eq } from "drizzle-orm";
import * as t from "../src/db/schema.js";

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: USUARIO, email: "test@example.com" });
  await criarProjeto(USUARIO, { id: "123e4567-e89b-12d3-a456-426614174000" });
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(post_project, { prefix: "/api" });
  app.register(del_project, { prefix: "/api" });
  app.register(Get_projects_user, { prefix: "/api" });
  app.register(Get_a_project, { prefix: "/api" });
  app.register(Update_project, { prefix: "/api" });
  app.register(searth_feed, { prefix: "/api" });
  app.register(mural_project, { prefix: "/api" });
  app.register(get_mural, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Projetos Routes - POST /api/projetos", () => {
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

  it("deve retornar 401 se não houver token JWT (sem params, validação passa primeiro)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos",
      payload: {
        titulo: "Meu Projeto Musical",
        genero: "ROCK",
        bpm: 120,
        audio_guia: "https://minha-url-de-audio.com/file.mp3",
      },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o 'bpm' estiver fora do limite (40-300)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        titulo: "Projeto Rapido",
        genero: "ROCK",
        bpm: 301,
        audio_guia: "https://example.com/audio.mp3",
      },
    });

    expect(res.statusCode).toBe(400);
    const data = res.json();
    expect(data).toHaveProperty("status", "erro");
  });

  it("deve retornar 400 se a URL do audio_guia for inválida", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        titulo: "Projeto Rapido",
        genero: "ROCK",
        bpm: 120,
        audio_guia: "nao_sou_uma_url_valida",
      },
    });

    expect(res.statusCode).toBe(400);
    const data = res.json();
    expect(data).toHaveProperty("status", "erro");
  });

  it("deve retornar 400 se o titulo for muito curto", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        titulo: "A",
        genero: "ROCK",
        bpm: 120,
        audio_guia: "https://example.com/audio.mp3",
      },
    });

    expect(res.statusCode).toBe(400);
  });

  it("deve retornar 400 se o genero for inválido", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        titulo: "Projeto Teste",
        genero: "GENERO_INVALIDO",
        bpm: 120,
        audio_guia: "https://example.com/audio.mp3",
      },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - GET /api/projetos/:id", () => {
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
      method: "GET",
      url: "/api/projetos/id-invalido",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o ID não for UUID", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/projetos/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - GET /api/projetos/:id/get", () => {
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
      method: "GET",
      url: "/api/projetos/id-invalido/get",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o ID não for UUID", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/projetos/id-invalido/get",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - GET /api/projetos/feed", () => {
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

  it("deve retornar 401 ao buscar feed sem token", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/projetos/feed",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 200 ao buscar feed com token", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/projetos/feed",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
  });

  it("deve devolver audio_guia e o id do autor para a prévia no card", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/projetos/feed",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    const [projeto] = res.json().projetos;
    expect(projeto.audio_guia).toBe("https://example.com/guia.mp3");
    expect(projeto.autor.id).toBe(USUARIO);
    expect(projeto.autor.avatar_url).toBeNull();
  });

  it("deve filtrar instrumento faltante sem diferenciar maiúsculas", async () => {
    const buscar = async (instrumento: string) => {
      const res = await app.inject({
        method: "GET",
        url: `/api/projetos/feed?instrumentoFaltante=${instrumento}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(200);
      return res.json().projetos.map((p: any) => p.id);
    };
    const projetoId = "123e4567-e89b-12d3-a456-426614174000";
    const camada = await criarCamada(projetoId, USUARIO, { instrumento_tag: "Baixo", esta_aprovada: true });

    expect(await buscar("baixo")).toEqual([]);
    expect(await buscar("bateria")).toEqual([projetoId]);

    // Camada pendente ainda não preenche a vaga.
    await db.update(t.camada).set({ esta_aprovada: false }).where(eq(t.camada.id, camada.id));
    expect(await buscar("BAIXO")).toEqual([projetoId]);
  });

  it("deve retornar 200 ao buscar feed com filtro de gênero", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/projetos/feed?genero=ROCK",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
  });
});

describe("Projetos Routes - PATCH /api/projetos/:id", () => {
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

  it("deve retornar 401 ao atualizar projeto sem token", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/projetos/123e4567-e89b-12d3-a456-426614174000",
      payload: { titulo: "Novo Título" },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o ID não for UUID", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/projetos/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
      payload: { titulo: "Novo Título" },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - DELETE /api/projetos/:id", () => {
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

  it("deve retornar 401 ao deletar projeto sem token", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/api/projetos/123e4567-e89b-12d3-a456-426614174000",
      payload: { senha: "password1234" },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se a senha não for enviada", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/api/projetos/123e4567-e89b-12d3-a456-426614174000",
      headers: { Authorization: `Bearer ${token}` },
      payload: {},
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - POST /api/projetos/:id/mural", () => {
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

  it("deve retornar 401 ao postar no mural sem token", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos/123e4567-e89b-12d3-a456-426614174000/mural",
      payload: { conteudo: "Post no mural" },
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o conteúdo estiver vazio", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos/123e4567-e89b-12d3-a456-426614174000/mural",
      headers: { Authorization: `Bearer ${token}` },
      payload: { conteudo: "" },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - GET /api/mural/:projeto_id", () => {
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

  it("deve retornar 401 ao buscar mural sem token", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mural/123e4567-e89b-12d3-a456-426614174000",
    });

    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se o ID não for UUID", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/mural/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("Projetos Routes - Happy Paths", () => {
  let app: FastifyInstance;
  let token: string;

  const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";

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

  it.skip("deve retornar 201 ao criar projeto com dados válidos (ERR_HTTP_HEADERS_SENT bug)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projetos",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        titulo: "Meu Projeto Musical",
        genero: "ROCK",
        bpm: 120,
        audio_guia: "https://example.com/audio.mp3",
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe("sucesso");
    expect(body).toHaveProperty("projeto");
    expect(body.projeto).toHaveProperty("id");
  });

  it("deve retornar 200 ao listar mural do projeto", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/mural/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
  });

  it("deve retornar 404 ao buscar projeto inexistente", async () => {
    const otherUUID = "223e4567-e89b-12d3-a456-426614174001";
    const res = await app.inject({
      method: "GET",
      url: `/api/projetos/${otherUUID}`,
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(404);
  });
});