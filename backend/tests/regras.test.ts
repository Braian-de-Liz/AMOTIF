// Regras que dependem de consultas reais: contagens, paginação, versões/branches e exclusão de conta.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { audioUrlFor } from "./helpers/storage_env.js";
import cookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import { eq } from "drizzle-orm";
import Fastify, { type FastifyInstance } from "fastify";
import * as t from "../src/db/schema.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { executarLimpeza } from "../src/services/cleanupService.js";
import { Plugin_Routes } from "../src/routers/plugin_routes.js";
import { bancoPlugin, criarCamada, criarColaborador, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";

const EU = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTRO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SENHA = "senha-correta";

let app: FastifyInstance;
let baseUrl: string;
let senhaHash: string;
let apagados: string[];

beforeAll(async () => {
    senhaHash = await Bun.password.hash(SENHA);
    app = Fastify();
    app.register(fastifyJwt, { secret: "segredo-de-teste" });
    app.register(cookie);
    app.register(import("@fastify/multipart"));
    app.register(bancoPlugin);
    app.decorate("storage", {
        uploadAudio: async () => ({ fileUrl: "", path: "" }),
        deleteAudio: async (path: string) => { apagados.push(path); },
        signUrls: async (urls: string[]) => new Map(urls.map((u) => [u, u])),
    });
    app.setErrorHandler(globalErrorHandler);
    app.register(Plugin_Routes, { prefix: "/api" });
    await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = `http://127.0.0.1:${(app.server.address() as any).port}`;
});
afterAll(async () => { await app.close(); });
beforeEach(async () => {
    apagados = [];
    await limparBanco();
    await criarUsuario({ id: EU, nome_completo: "Maria Baixista", senha: senhaHash, instrumentos: ["Baixo"] });
    await criarUsuario({ id: OUTRO, nome_completo: "Joao Guitarrista", senha: senhaHash, instrumentos: null });
});

async function http(method: string, url: string, corpo?: unknown, quem = EU) {
    const token = app.jwt.sign({ id: quem, nome: "Fulano", email: "fulano@example.com" });
    const res = await fetch(`${baseUrl}/api${url}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(corpo === undefined ? {} : { "content-type": "application/json" }) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await res.text();
    return { status: res.status, corpo: texto ? JSON.parse(texto) : null };
}

describe("Seguir", () => {
    it("isFollowing diz se EU sigo a pessoa, não o contrário", async () => {
        const perfil = async (id: string, quem: string) => (await http("GET", `/usuario/${id}/completo`, undefined, quem)).corpo.usuario;
        await http("POST", `/follow/${OUTRO}`);

        expect(await perfil(OUTRO, EU)).toMatchObject({ isFollowing: true, _count: { seguidores: 1, seguindo: 0 }, instrumentos: [] });
        expect(await perfil(EU, OUTRO)).toMatchObject({ isFollowing: false, _count: { seguidores: 0, seguindo: 1 } });

        const busca = await http("GET", "/search/user?query=guitarrista");
        expect(busca.corpo.resultados).toHaveLength(1);
        expect(busca.corpo.resultados[0]).toMatchObject({ id: OUTRO, isFollowing: true, _count: { seguidores: 1, projetos_criados: 0 } });
        expect(await db.$count(t.notification, eq(t.notification.userId, OUTRO))).toBe(1);
    });

    it("alterna, e deixar de seguir quem não segue → 404", async () => {
        expect((await http("POST", `/follow/${OUTRO}`)).corpo.seguindo).toBe(true);
        expect((await http("POST", `/follow/${OUTRO}`)).corpo.seguindo).toBe(false);
        expect((await http("DELETE", `/follow/${OUTRO}`)).status).toBe(404);
        expect((await http("POST", "/follow/cccccccc-cccc-4ccc-8ccc-cccccccccccc")).status).toBe(404);
    });
});

describe("Busca", () => {
    it("por instrumento exato; % e _ não são curingas", async () => {
        const achar = async (q: string) => (await http("GET", `/search/user?${q}`)).corpo.resultados.map((u: any) => u.id);
        expect(await achar("instrumento=Baixo")).toEqual([EU]);
        expect(await achar(`query=${encodeURIComponent("%%")}`)).toEqual([]);
        expect(await achar("query=Mar__")).toEqual([]);
        expect(await achar("query=MARIA")).toEqual([EU]);
        expect(await achar("query=maria&limite=-5&pagina=0")).toEqual([EU]);
    });

    it("de projetos por texto, faixa de bpm e marcações", async () => {
        const p = await criarProjeto(OUTRO, { titulo: "Samba 100% feliz", bpm: 100, escala: "Am" });
        await criarProjeto(OUTRO, { titulo: "Outro", bpm: 180 });
        await http("POST", `/like/${p.id}`);
        const res = await http("GET", `/search/projects?query=${encodeURIComponent("100%")}&bpm_max=120&escala=am`);
        expect(res.corpo.resultados).toHaveLength(1);
        expect(res.corpo.resultados[0]).toMatchObject({ id: p.id, userHasLiked: true, userHasFavorited: false, _count: { camadas: 0, colaboradores: 0 } });
    });
});

describe("Paginação", () => {
    it("feed percorre tudo sem repetir, mesmo com datas iguais", async () => {
        const createdAt = new Date("2026-01-01T12:00:00Z");
        for (let i = 0; i < 53; i++) await criarProjeto(OUTRO, { titulo: `P${i}`, createdAt });

        const p1 = (await http("GET", "/projetos/feed")).corpo;
        const p2 = (await http("GET", `/projetos/feed?cursor=${p1.nextCursor}`)).corpo;
        expect(p1.projetos).toHaveLength(50);
        expect(p2.projetos).toHaveLength(3);
        expect(p2.nextCursor).toBeNull();
        expect(new Set([...p1.projetos, ...p2.projetos].map((p: any) => p.id)).size).toBe(53);
        expect(p1.projetos[0].createdAt).toBe(createdAt.toISOString());
    });

    it("mural e projetos do usuário", async () => {
        const p = await criarProjeto(EU);
        for (let i = 0; i < 5; i++) {
            await db.insert(t.muralPost).values({ projetoId: p.id, autorId: EU, conteudo: `${i}`, createdAt: new Date(1_700_000_000_000 + i) });
            await criarProjeto(EU, { createdAt: new Date(1_600_000_000_000 + i * 1000) });
        }
        const m1 = (await http("GET", `/mural/${p.id}?limite=3`)).corpo;
        const m2 = (await http("GET", `/mural/${p.id}?limite=3&cursor=${m1.nextCursor}`)).corpo;
        expect([...m1.mural, ...m2.mural].map((x: any) => x.conteudo)).toEqual(["4", "3", "2", "1", "0"]);

        const vistos: string[] = [];
        let cursor: string | null = "";
        while (cursor !== null) {
            const pagina: any = (await http("GET", `/projetos/${EU}/get?limit=4${cursor && `&cursor=${encodeURIComponent(cursor)}`}`)).corpo;
            vistos.push(...pagina.projetos.map((x: any) => x.id));
            cursor = pagina.nextCursor;
        }
        expect(new Set(vistos).size).toBe(6);
        expect(vistos).toHaveLength(6);
    });
});

describe("Favoritos e likes", () => {
    it("lista favoritos com autor e contagens, sem os projetos apagados", async () => {
        const p = await criarProjeto(OUTRO, { titulo: "Vivo" });
        const morto = await criarProjeto(OUTRO, { titulo: "Morto" });
        await criarCamada(p.id, OUTRO);
        for (const { id } of [p, morto]) expect((await http("POST", `/projetos/favoritos/${id}`)).corpo.favoritado).toBe(true);
        await db.update(t.projeto).set({ deletedAt: new Date() }).where(eq(t.projeto.id, morto.id));

        const { favoritos } = (await http("GET", "/projetos/favoritos")).corpo;
        expect(favoritos).toHaveLength(1);
        expect(favoritos[0]).toMatchObject({ titulo: "Vivo", autor: { nome_completo: "Joao Guitarrista" }, _count: { camadas: 1, colaboradores: 0 } });
    });

    it("curtir de novo descurte e a contagem acompanha", async () => {
        const p = await criarProjeto(OUTRO);
        await http("POST", `/like/${p.id}`, undefined, OUTRO);
        await http("POST", `/like/${p.id}`);
        expect(await db.$count(t.like)).toBe(2);
        await http("POST", `/like/${p.id}`);
        expect(await db.$count(t.like)).toBe(1);
        expect(await db.$count(t.notification)).toBe(1);
    });
});

describe("Projeto", () => {
    it("atualiza só o que foi enviado e aceita corpo vazio", async () => {
        const p = await criarProjeto(EU, { titulo: "Antigo", bpm: 90 });
        expect((await http("PATCH", `/projetos/${p.id}`, { titulo: "Novo" })).corpo.projeto).toMatchObject({ titulo: "Novo", bpm: 90 });
        expect((await http("PATCH", `/projetos/${p.id}`, {})).status).toBe(200);
    });

    it("publicar avisa os seguidores", async () => {
        await http("POST", `/follow/${EU}`, undefined, OUTRO);
        const res = await http("POST", "/projetos", { titulo: "Novo", genero: "ROCK", bpm: 120, audio_guia: audioUrlFor(EU, "g.mp3") });
        expect(res.status).toBe(201);
        const avisos = (await http("GET", "/notifications", undefined, OUTRO)).corpo.notificacoes;
        expect(avisos[0]).toMatchObject({ tipo: "PROJECT_RELEASED", origem: { nome_completo: "Maria Baixista" } });
    });
});

describe("Convite", () => {
    it("aceitar cria o colaborador com o papel do convite e gasta o convite", async () => {
        const p = await criarProjeto(OUTRO);
        const [c] = await db.insert(t.convite).values({
            projetoId: p.id, remetenteId: OUTRO, email_destinatario: "fulano@example.com", papel: "PRODUTOR", expira_em: new Date(Date.now() + 60_000),
        }).returning();
        const aceitar = () => http("POST", `/colaboration/${p.id}/accept`, { token_convite: c.token_convite });
        expect((await aceitar()).status).toBeLessThan(300);
        expect(await db.select().from(t.colaborador)).toMatchObject([{ userId: EU, papel: "PRODUTOR" }]);
        expect((await aceitar()).status).toBe(404);
    });
});

describe("Versões e branches", () => {
    async function preparar() {
        const p = await criarProjeto(EU);
        const res = await http("POST", `/layer/${p.id}`, { nome_trilha: "Baixo", audio_url: audioUrlFor(EU, "v1.mp3"), instrumento_tag: "Baixo" });
        expect(res.status).toBe(201);
        return { projetoId: p.id, id: res.corpo.camada.id as string };
    }
    const versoes = async (id: string) => (await http("GET", `/layer/${id}/versions`)).corpo.versoes;

    it("branch, troca, merge e exclusão", async () => {
        const { id } = await preparar();
        const [v1] = await versoes(id);
        const criada = await http("POST", `/layer/${id}/branches`, { nome: "teste", baseVersionId: v1.id });
        expect(criada.status).toBe(201);
        expect(criada.corpo.branch).toMatchObject({ nome: "teste", isMain: false, baseVersion: { versionNumber: 1 }, createdBy: { id: EU } });
        expect((await http("POST", `/layer/${id}/branches`, { nome: "teste", baseVersionId: v1.id })).status).toBe(400);

        // A camada avança depois da branch: o merge precisa do próximo número livre, não do seguinte ao da main.
        await http("POST", `/layer/${id}/versions`, { mensagem: "commit" });
        await http("POST", `/layer/${id}/versions`, { mensagem: "commit" });
        expect((await http("PATCH", `/layer/${id}/switch-branch/${criada.corpo.branch.id}`, {})).corpo.versao.versionNumber).toBe(1);

        const merge = await http("POST", `/layer/${id}/branches/${criada.corpo.branch.id}/merge`, {});
        expect(merge.corpo.versao.versionNumber).toBe(4);
        expect((await versoes(id)).map((v: any) => v.versionNumber)).toEqual([4, 3, 2, 1]);

        const { branches } = (await http("GET", `/layer/${id}/branches`)).corpo;
        expect(branches.map((b: any) => [b.nome, b.headVersion.versionNumber])).toEqual([["main", 4], ["teste", 1]]);
        expect((await http("DELETE", `/layer/${id}/branches/${branches[0].id}`)).status).toBe(400);
        expect((await http("DELETE", `/layer/${id}/branches/${branches[1].id}`)).status).toBe(200);
    });

    it("tag, restauração e versão de outra camada", async () => {
        const { id } = await preparar();
        const outra = await preparar();
        const [v1] = await versoes(id);
        expect((await http("PATCH", `/layer/${id}/versions/${v1.id}/tag`, { tag: "v1.0" })).corpo.versao.tag).toBe("v1.0");
        expect((await http("PATCH", `/layer/${id}/restore/${v1.id}`, {})).status).toBe(200);
        const alheia = await http("PATCH", `/layer/${outra.id}/restore/${v1.id}`, {});
        expect(alheia.status).toBe(400);
        expect(alheia.corpo.mensagem).toBe("Versão não encontrada nesta camada");
    });

    it("histórico some junto com o projeto apagado", async () => {
        const { id, projetoId } = await preparar();
        const [v1] = await versoes(id);
        await db.update(t.projeto).set({ deletedAt: new Date() }).where(eq(t.projeto.id, projetoId));
        expect((await http("GET", `/layer/${id}/versions`)).status).toBe(404);
        expect((await http("GET", `/layer/${id}/versions/${v1.id}`)).status).toBe(404);
    });

    it("excluir a camada funciona mesmo com branches", async () => {
        const { id } = await preparar();
        expect((await http("DELETE", `/layer/${id}`)).status).toBe(200);
        expect(await db.$count(t.layerBranch)).toBe(0);
        expect(apagados).toEqual([`${EU}/v1.mp3`]);
    });
});

describe("Excluir conta", () => {
    const excluir = (senha = SENHA) => http("DELETE", `/usuario/${EU}`, { senha });

    it("com projetos, camadas e branches; apaga também os áudios dela em projetos de outros", async () => {
        const meu = await criarProjeto(EU, { audio_guia: audioUrlFor(EU, "guia.mp3") });
        const alheio = await criarProjeto(OUTRO, { audio_guia: audioUrlFor(OUTRO, "guia.mp3") });
        await criarColaborador(alheio.id, EU);
        for (const projetoId of [meu.id, alheio.id]) {
            const res = await http("POST", `/layer/${projetoId}`, { nome_trilha: "Baixo", audio_url: audioUrlFor(EU, `${projetoId}.mp3`), instrumento_tag: "Baixo" });
            expect(res.status).toBe(201);
        }

        expect((await excluir("senha-errada")).status).toBe(400);
        expect((await excluir()).status).toBe(202);
        expect(await db.$count(t.user)).toBe(1);
        expect(await db.$count(t.projeto)).toBe(1);
        expect(await db.$count(t.camada)).toBe(0);
        expect(apagados.sort()).toEqual([`${EU}/guia.mp3`, `${EU}/${meu.id}.mp3`, `${EU}/${alheio.id}.mp3`].sort());
    });

    it("preserva a camada de outra pessoa em que ela criou versões e branches", async () => {
        const p = await criarProjeto(OUTRO);
        const camada = await criarCamada(p.id, OUTRO, {}, [{}, { autorId: EU }]);
        await db.insert(t.layerBranch).values({
            nome: "main", camadaId: camada.id, isMain: true, createdById: EU,
            baseVersionId: camada.currentVersionId!, headVersionId: camada.currentVersionId!,
        });

        expect((await excluir()).status).toBe(202);
        const versoes = await db.select().from(t.layerVersion);
        expect(versoes).toHaveLength(2);
        expect(versoes.every((v) => v.autorId === OUTRO)).toBe(true);
        expect(await db.select().from(t.layerBranch)).toMatchObject([{ createdById: OUTRO }]);
        expect((await db.select().from(t.camada))[0].currentVersionId).toBe(camada.currentVersionId);
    });
});

describe("Limpeza periódica", () => {
    it("remove só o que venceu", async () => {
        const antigo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
        const futuro = new Date(Date.now() + 60_000);
        const p = await criarProjeto(EU);
        await db.insert(t.convite).values([antigo, futuro].map((expira_em) => ({ projetoId: p.id, remetenteId: EU, email_destinatario: "x@example.com", expira_em })));
        await db.insert(t.refreshToken).values([antigo, futuro].map((expiresAt, i) => ({ token: `${i}`, userId: EU, expiresAt })));
        await db.insert(t.notification).values([
            { userId: EU, tipo: "NEW_LIKE", mensagem: "lida antiga", lida: true, createdAt: antigo },
            { userId: EU, tipo: "NEW_LIKE", mensagem: "não lida antiga", createdAt: antigo },
            { userId: EU, tipo: "NEW_LIKE", mensagem: "lida nova", lida: true },
        ]);
        expect(await executarLimpeza(db)).toEqual({ convitesRemovidos: 1, notificacoesRemovidas: 1, tokensRemovidos: 1 });
    });
});
