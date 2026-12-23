// Comentários marcados no tempo: quem vê, quem comenta, quem edita, resolve e apaga.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import Fastify from "fastify";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import * as t from "../src/db/schema.js";
import { bancoPlugin, criarCamada, criarColaborador, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";

import { listar_comentarios } from "../src/routers/comentarios/listar_comentarios.js";
import { criar_comentario } from "../src/routers/comentarios/criar_comentario.js";
import { atualizar_comentario } from "../src/routers/comentarios/atualizar_comentario.js";
import { deletar_comentario } from "../src/routers/comentarios/deletar_comentario.js";

const DONO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const AUTOR_CAMADA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"; // músico que enviou a camada
const COLAB = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";        // papel configurável
const ESTRANHO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PROJETO = "11111111-1111-4111-8111-111111111111";
const CAMADA = "33333333-3333-4333-8333-333333333333";
const COMENTARIO = "77777777-7777-4777-8777-777777777777";

async function resetState() {
    await limparBanco();
    for (const id of [DONO, AUTOR_CAMADA, COLAB, ESTRANHO]) await criarUsuario({ id });
    await criarProjeto(DONO, { id: PROJETO, titulo: "Samba" });
    await criarColaborador(PROJETO, AUTOR_CAMADA);
    await criarColaborador(PROJETO, COLAB);
    await criarCamada(PROJETO, AUTOR_CAMADA, { id: CAMADA }, [{}, {}]);
    await db.insert(t.comentario).values({
        id: COMENTARIO, camadaId: CAMADA, autorId: COLAB, segundos: 12.5, texto: "baixo atravessa aqui", versaoNumero: 1,
    });
}

const mudarPapelColab = (papel: "PRODUTOR" | "MUSICO" | "OUVINTE") =>
    db.update(t.colaborador).set({ papel }).where(eq(t.colaborador.userId, COLAB));
const lerComentarios = () => db.select().from(t.comentario);
const lerNotificacoes = () => db.select().from(t.notification);

let app: FastifyInstance;
let baseUrl: string;
const auth = (id: string) => ({ Authorization: `Bearer ${app.jwt.sign({ id, nome: "Fulano", email: "x@example.com" })}` });

// Servidor real + fetch, como em authorization.test.ts (o inject no Bun continua o handler após resposta de hook).
async function http(opts: { method: string; url: string; who: string; payload?: unknown }) {
    const headers: Record<string, string> = { ...auth(opts.who), "content-type": "application/json" };
    const body = opts.method === "GET" ? undefined : JSON.stringify(opts.payload ?? {});
    if (opts.method === "GET") delete headers["content-type"];
    const res = await fetch(`${baseUrl}${opts.url}`, { method: opts.method, headers, body });
    const text = await res.text();
    return { statusCode: res.status, json: () => JSON.parse(text) };
}

beforeAll(async () => {
    app = Fastify();
    app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing" });
    app.register(bancoPlugin);
    app.setErrorHandler(globalErrorHandler);
    for (const plugin of [listar_comentarios, criar_comentario, atualizar_comentario, deletar_comentario]) {
        app.register(plugin as any, { prefix: "/api" });
    }
    await app.ready();
    await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = `http://127.0.0.1:${(app.server.address() as any).port}`;
});

afterAll(async () => { await app.close(); });
beforeEach(resetState);

const listar = (who: string) => http({ method: "GET", url: `/api/layer/${CAMADA}/comentarios`, who });
const criar = (who: string, payload: unknown = { segundos: 42.3, texto: "  entra meio atrasado  " }) =>
    http({ method: "POST", url: `/api/layer/${CAMADA}/comentarios`, who, payload });
const atualizar = (who: string, payload: unknown) => http({ method: "PATCH", url: `/api/comentarios/${COMENTARIO}`, who, payload });
const apagar = (who: string) => http({ method: "DELETE", url: `/api/comentarios/${COMENTARIO}`, who });

describe("Comentários - listar", () => {
    it("participante vê os comentários com autor", async () => {
        const res = await listar(DONO);
        expect(res.statusCode).toBe(200);
        const [c] = res.json().comentarios;
        expect(c).toMatchObject({ segundos: 12.5, texto: "baixo atravessa aqui", versaoNumero: 1, resolvido: false });
        expect(c.autor.id).toBe(COLAB);
    });

    it("ouvinte também vê", async () => {
        await mudarPapelColab("OUVINTE");
        expect((await listar(COLAB)).statusCode).toBe(200);
    });

    it("usuário de fora do projeto → 403", async () => {
        expect((await listar(ESTRANHO)).statusCode).toBe(403);
    });

    it("camada apagada → 404", async () => {
        await db.update(t.camada).set({ deletedAt: new Date() });
        expect((await listar(DONO)).statusCode).toBe(404);
    });
});

describe("Comentários - criar", () => {
    it("ouvinte comenta; texto é aparado e a versão atual é registrada", async () => {
        await mudarPapelColab("OUVINTE");
        const res = await criar(COLAB);
        expect(res.statusCode).toBe(201);
        expect(res.json().comentario).toMatchObject({ segundos: 42.3, texto: "entra meio atrasado", versaoNumero: 2 });
    });

    it("notifica o autor da camada com o instante formatado", async () => {
        await criar(DONO);
        const notificacoes = await lerNotificacoes();
        expect(notificacoes).toHaveLength(1);
        expect(notificacoes[0]).toMatchObject({ userId: AUTOR_CAMADA, actorId: DONO, tipo: "NEW_COMMENT", projetoId: PROJETO });
        expect(notificacoes[0].mensagem).toContain("0:42");
    });

    it("autor da camada comentando a própria camada não gera notificação", async () => {
        await criar(AUTOR_CAMADA);
        expect(await lerNotificacoes()).toHaveLength(0);
    });

    it("usuário de fora → 403 e nada é gravado", async () => {
        const res = await criar(ESTRANHO);
        expect(res.statusCode).toBe(403);
        expect(await lerComentarios()).toHaveLength(1);
    });

    it("texto só com espaços → 400", async () => {
        expect((await criar(DONO, { segundos: 1, texto: "   " })).statusCode).toBe(400);
    });

    it("posição negativa ou texto longo demais → 400", async () => {
        expect((await criar(DONO, { segundos: -1, texto: "x" })).statusCode).toBe(400);
        expect((await criar(DONO, { segundos: 1, texto: "x".repeat(501) })).statusCode).toBe(400);
    });
});

describe("Comentários - editar e resolver", () => {
    it("autor do comentário edita o texto", async () => {
        const res = await atualizar(COLAB, { texto: "corrigido" });
        expect(res.statusCode).toBe(200);
        expect(res.json().comentario.texto).toBe("corrigido");
    });

    it("outra pessoa não edita o texto, nem o dono → 403", async () => {
        expect((await atualizar(DONO, { texto: "não" })).statusCode).toBe(403);
        expect((await lerComentarios())[0].texto).toBe("baixo atravessa aqui");
    });

    it("autor da camada, dono e produtor resolvem", async () => {
        for (const who of [AUTOR_CAMADA, DONO]) {
            const res = await atualizar(who, { resolvido: true });
            expect(res.statusCode).toBe(200);
            expect(res.json().comentario.resolvido).toBe(true);
        }
    });

    it("músico que não escreveu nem é autor da camada não resolve → 403", async () => {
        await db.update(t.comentario).set({ autorId: DONO });
        await mudarPapelColab("MUSICO");
        expect((await atualizar(COLAB, { resolvido: true })).statusCode).toBe(403);
    });

    it("produtor resolve comentário de outra pessoa", async () => {
        await db.update(t.comentario).set({ autorId: DONO });
        await mudarPapelColab("PRODUTOR");
        expect((await atualizar(COLAB, { resolvido: true })).statusCode).toBe(200);
    });

    it("corpo vazio → 400; comentário inexistente → 404", async () => {
        expect((await atualizar(COLAB, {})).statusCode).toBe(400);
        await db.delete(t.comentario);
        expect((await atualizar(COLAB, { resolvido: true })).statusCode).toBe(404);
    });

    it("usuário de fora não descobre o comentário → 404", async () => {
        expect((await atualizar(ESTRANHO, { resolvido: true })).statusCode).toBe(404);
    });
});

describe("Comentários - apagar", () => {
    it("autor do comentário apaga", async () => {
        expect((await apagar(COLAB)).statusCode).toBe(200);
        expect(await lerComentarios()).toHaveLength(0);
    });

    it("dono do projeto apaga comentário de outra pessoa", async () => {
        expect((await apagar(DONO)).statusCode).toBe(200);
    });

    it("autor da camada não apaga comentário alheio → 403", async () => {
        expect((await apagar(AUTOR_CAMADA)).statusCode).toBe(403);
        expect(await lerComentarios()).toHaveLength(1);
    });
});
