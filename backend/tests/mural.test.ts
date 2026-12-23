import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { Deletar_Comentario } from "../src/routers/projetos/mural_delete.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { bancoPlugin, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import * as t from "../src/db/schema.js";

const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";
const OTHER_UUID = "223e4567-e89b-12d3-a456-426614174001";

beforeAll(async () => {
  await limparBanco();
  await criarUsuario({ id: VALID_UUID, email: "test@example.com" });
  await criarProjeto(VALID_UUID, { id: VALID_UUID });
  await db.insert(t.muralPost).values({ id: VALID_UUID, projetoId: VALID_UUID, autorId: VALID_UUID, conteudo: "oi" });
});

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.register(cors, { origin: true });
  app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing", sign: { expiresIn: "2d" } });
  app.register(bancoPlugin);
  app.setErrorHandler(globalErrorHandler);

  app.register(Deletar_Comentario, { prefix: "/api" });

  await app.ready();
  return app;
}

describe("Mural Delete - DELETE /api/projetos/:projetoId/mural/:comentarioId", () => {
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
      method: "DELETE",
      url: `/api/projetos/${VALID_UUID}/mural/${VALID_UUID}`,
    });
    expect(res.statusCode).toBe(401);
  });

  it("deve retornar 400 se IDs não forem UUID", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/api/projetos/id-invalido/mural/id-invalido",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(400);
  });

  it("deve retornar 404 se comentário não existir", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/projetos/${VALID_UUID}/mural/${OTHER_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
    const body = res.json();
    expect(body.mensagem).toContain("não encontrado");
  });

  it("deve retornar 200 ao deletar comentário próprio (happy path)", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/projetos/${VALID_UUID}/mural/${VALID_UUID}`,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("sucesso");
    expect(body.mensagem).toContain("excluído");
  });

  it("deve retornar 403 se usuário não for autor nem dono do projeto", async () => {
    await criarUsuario({ id: OTHER_UUID });
    const projeto = await criarProjeto(OTHER_UUID);
    await db.insert(t.muralPost).values({ id: OTHER_UUID, projetoId: projeto.id, autorId: OTHER_UUID, conteudo: "alheio" });

    const otherToken = app.jwt.sign({ id: VALID_UUID, nome: "Outro", email: "outro@test.com" });
    const res = await app.inject({
      method: "DELETE",
      url: `/api/projetos/${projeto.id}/mural/${OTHER_UUID}`,
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(res.statusCode).toBe(403);
  });
});
