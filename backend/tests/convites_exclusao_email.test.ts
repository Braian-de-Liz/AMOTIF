// Regressões: recusar convite, exclusão com áudio ausente no Storage e e-mail sem diferenciar maiúsculas.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { audioUrlFor } from "./helpers/storage_env.js";
import Fastify from "fastify";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { eq } from "drizzle-orm";
import * as t from "../src/db/schema.js";
import { bancoPlugin, criarCamada, criarColaborador, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { normalizarEmail, emailIgual } from "../src/lib/normalizar_email.js";
import { isObjetoInexistente } from "../src/lib/upload.js";
import { deleteOwnedAudios } from "../src/lib/safe_delete.js";

import { Reject_Invite } from "../src/routers/colaboration/reject_invite.js";
import { delete_layer } from "../src/routers/layers/delete_layer.js";
import { login_user } from "../src/routers/user/login.js";
import { User_register } from "../src/routers/user/cadastro.js";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DONO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PROJETO = "11111111-1111-4111-8111-111111111111";
const CAMADA = "33333333-3333-4333-8333-333333333333";

const SAMBISTA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

let eventos: string[];            // arquivos apagados, com o estado do banco naquele momento
let storageFalhaEm: Set<string>;  // paths cujo delete no Storage lança erro
let senhaHash: string;

async function resetState() {
    eventos = [];
    storageFalhaEm = new Set();
    await limparBanco();
    // Conta antiga, gravada com maiúsculas.
    await criarUsuario({ id: USER, email: "Maria@Example.com", senha: senhaHash, nome_completo: "Maria Teste" });
    await criarUsuario({ id: DONO });
    await criarUsuario({ id: SAMBISTA });
    await criarProjeto(DONO, { id: PROJETO, titulo: "Samba" });
    await criarColaborador(PROJETO, SAMBISTA);
    await criarCamada(PROJETO, USER, { id: CAMADA, audio_url: audioUrlFor(USER, "atual.mp3") }, [{ audio_url: audioUrlFor(USER, "v1.mp3") }]);
    for (const email_destinatario of ["maria@example.com", "maria@example.com", "outra@example.com"]) { // um repetido
        await db.insert(t.convite).values({ projetoId: PROJETO, remetenteId: DONO, email_destinatario, expira_em: new Date(Date.now() + 60_000) });
    }
}

const emailsConvidados = async () => (await db.select().from(t.convite)).map((c) => c.email_destinatario);

const infraMock = fp(async (fastify: FastifyInstance) => {
    fastify.decorate("storage", {
        uploadAudio: async () => ({ fileUrl: "", path: "" }),
        deleteAudio: async (path: string) => {
            const camadaNoBanco = await db.$count(t.camada) > 0;
            eventos.push(`${path.split("/").pop()} ${camadaNoBanco ? "antes" : "depois"} do banco`);
            if (storageFalhaEm.has(path.split("/").pop()!)) throw new Error("Storage fora do ar");
        },
    } as any);
});

let app: FastifyInstance;
let baseUrl: string;
const auth = (id: string, email: string) => ({ Authorization: `Bearer ${app.jwt.sign({ id, nome: "Maria", email })}` });

async function http(method: string, url: string, headers: Record<string, string> = {}, payload?: unknown) {
    const h: Record<string, string> = { ...headers };
    let body: string | undefined;
    if (payload !== undefined) { h["content-type"] = "application/json"; body = JSON.stringify(payload); }
    const res = await fetch(`${baseUrl}${url}`, { method, headers: h, body });
    const text = await res.text();
    return { statusCode: res.status, json: () => JSON.parse(text) };
}

beforeAll(async () => {
    senhaHash = await Bun.password.hash("SenhaForte#1");
    app = Fastify();
    app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing" });
    app.register(import("@fastify/cookie"));
    app.register(bancoPlugin);
    app.register(infraMock);
    app.setErrorHandler(globalErrorHandler);
    for (const plugin of [Reject_Invite, delete_layer, login_user, User_register]) {
        app.register(plugin as any, { prefix: "/api" });
    }
    await app.ready();
    await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = `http://127.0.0.1:${(app.server.address() as any).port}`;
});

afterAll(async () => { await app.close(); });
beforeEach(resetState);

describe("Recusar convite", () => {
    it("apaga os convites do projeto para o e-mail de quem recusa e não mexe em colaboradores", async () => {
        const res = await http("DELETE", `/api/colaboration/${PROJETO}/reject`, auth(USER, "Maria@Example.com"));
        expect(res.statusCode).toBe(200);
        expect(await emailsConvidados()).toEqual(["outra@example.com"]);
        expect(await db.$count(t.colaborador)).toBe(1);
        const [notificacao] = await db.select().from(t.notification);
        expect(notificacao).toMatchObject({ userId: DONO, tipo: "PROJECT_REJECT", projetoId: PROJETO });
    });

    it("sem convite pendente → 404 e nada é apagado", async () => {
        const res = await http("DELETE", `/api/colaboration/${PROJETO}/reject`, auth(USER, "ninguem@example.com"));
        expect(res.statusCode).toBe(404);
        expect(await emailsConvidados()).toHaveLength(3);
        expect(await db.$count(t.colaborador)).toBe(1);
    });
});

describe("Excluir camada com Storage instável", () => {
    it("apaga no banco antes de mexer no Storage", async () => {
        const res = await http("DELETE", `/api/layer/${CAMADA}`, auth(USER, "maria@example.com"));
        expect(res.statusCode).toBe(200);
        expect(eventos.sort()).toEqual(["atual.mp3 depois do banco", "v1.mp3 depois do banco"]);
    });

    it("falha ao apagar um arquivo não impede a exclusão nem os demais arquivos", async () => {
        storageFalhaEm.add("v1.mp3");
        const res = await http("DELETE", `/api/layer/${CAMADA}`, auth(USER, "maria@example.com"));
        expect(res.statusCode).toBe(200);
        expect(await db.$count(t.camada)).toBe(0);
        expect(eventos).toContain("atual.mp3 depois do banco");
    });

    it("deleteOwnedAudios devolve os paths que falharam", async () => {
        storageFalhaEm.add("v1.mp3");
        const falhas = await deleteOwnedAudios(app, [
            { url: audioUrlFor(USER, "v1.mp3"), ownerId: USER },
            { url: audioUrlFor(USER, "atual.mp3"), ownerId: USER },
        ]);
        expect(falhas).toEqual([`${USER}/v1.mp3`]);
    });

    it("isObjetoInexistente reconhece as respostas de 'não encontrado' do Supabase", () => {
        expect(isObjetoInexistente(400, '{"statusCode":"404","error":"not_found","message":"Object not found"}')).toBe(true);
        expect(isObjetoInexistente(404, "")).toBe(true);
        expect(isObjetoInexistente(400, '{"error":"InvalidKey"}')).toBe(false);
        expect(isObjetoInexistente(500, "not_found")).toBe(false);
    });
});

describe("E-mail sem diferenciar maiúsculas", () => {
    it("normalizarEmail apara espaços e baixa a caixa", () => {
        expect(normalizarEmail("  Maria@Example.COM ")).toBe("maria@example.com");
    });

    it("emailIgual acha a conta em qualquer caixa e não trata % e _ como curinga", async () => {
        const achar = (email: string) => db.$count(t.user, emailIgual(t.user.email, email));
        expect(await achar(" MARIA@example.com ")).toBe(1);
        expect(await achar("%@example.com")).toBe(0);
        expect(await achar("mari_@example.com")).toBe(0);
    });

    it("conta antiga gravada com maiúsculas entra digitando em minúsculas", async () => {
        const res = await http("POST", "/api/usuario/login", {}, { email: "maria@example.com", senha: "SenhaForte#1" });
        expect(res.statusCode).toBe(200);
    });

    it("cadastro com o mesmo e-mail em outra caixa é recusado", async () => {
        const res = await http("POST", "/api/usuario", {}, { nome_completo: "Maria Duplicada", email: "MARIA@example.com", senha: "OutraSenha#1", cpf: "52998224725" });
        expect(res.statusCode).toBe(400);
        expect(await db.$count(t.user)).toBe(3);
    });

    it("cadastro novo grava o e-mail normalizado", async () => {
        const res = await http("POST", "/api/usuario", {}, { nome_completo: "Joao Silva Teste", email: "Joao.Silva@Example.com", senha: "OutraSenha#1", cpf: "11144477735" });
        expect(res.statusCode).toBe(201);
        expect(await db.$count(t.user, eq(t.user.email, "joao.silva@example.com"))).toBe(1);
    });
});
