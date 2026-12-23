// Testes da matriz de autorização (Storage, layers, rollback, colaboração, soft-delete, PII, cleanup).
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { PUBLIC_BASE, audioUrlFor } from "./helpers/storage_env.js";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { globalErrorHandler } from "../src/lib/global_Error.js";
import { resolveSafeExtension } from "../src/lib/upload.js";

import { create_Layer } from "../src/routers/layers/create_layer.js";
import { update_layer } from "../src/routers/layers/update_layers.js";
import { delete_layer } from "../src/routers/layers/delete_layer.js";
import { patch_layer_status } from "../src/routers/layers/autorizar_layer.js";
import { rollback_route } from "../src/routers/versions/manage_branches.js";
import { post_project } from "../src/routers/projetos/create_project.js";
import { Update_project } from "../src/routers/projetos/update_project.js";
import { del_project } from "../src/routers/projetos/delete_project.js";
import { Deletar_user } from "../src/routers/user/delete_user.js";
import { Delete_Colab } from "../src/routers/colaboration/delete_colab.js";
import { list_invite } from "../src/routers/colaboration/list_invite.js";
import { colaborators } from "../src/routers/colaboration/colaboretors.js";
import { Get_user_with_counts } from "../src/routers/user/get_user_with_counts.js";
import { Get_a_project } from "../src/routers/projetos/get_project_details.js";
import { search_project } from "../src/routers/search/search_project.js";
import { Get_projects_user } from "../src/routers/projetos/get_projects.js";
import { criar_sugestao } from "../src/routers/sugestoes/criar_sugestao.js";
import { listar_sugestoes } from "../src/routers/sugestoes/listar_sugestoes.js";
import { Create_like } from "../src/routers/likes/like_create.js";
import { Toggle_favorite } from "../src/routers/projetos/togle_favorites.js";
import { cleanup_route } from "../src/routers/cleanup/cleanup.js";

import { eq } from "drizzle-orm";
import * as t from "../src/db/schema.js";
import { bancoPlugin, criarCamada, criarColaborador, criarProjeto, criarUsuario, db, limparBanco } from "./helpers/banco.js";

// ---------- IDs ----------
const AUTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";   // autor da camada
const DONO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";    // dono do projeto
const COLAB = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";   // colaborador do projeto
const ESTRANHO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PROJETO = "11111111-1111-4111-8111-111111111111";
const PROJETO_DEL = "22222222-2222-4222-8222-222222222222"; // soft-deletado
const CAMADA = "33333333-3333-4333-8333-333333333333";
const VERSAO = "44444444-4444-4444-8444-444444444444";

const AUDIO_AUTOR = audioUrlFor(AUTOR, "a1.mp3");
const AUDIO_AUTOR_2 = audioUrlFor(AUTOR, "a2.mp3");
const AUDIO_DONO = audioUrlFor(DONO, "guia.mp3");

const USER_EMAILS: Record<string, string> = {
    [AUTOR]: "autor@example.com", [DONO]: "dono@example.com", [COLAB]: "colab@example.com", [ESTRANHO]: "estranho@example.com",
};

// ---------- estado ----------
let deletedPaths: string[];
let senhaHash: string;

async function resetState() {
    deletedPaths = [];
    await limparBanco();
    for (const id of [AUTOR, DONO, COLAB, ESTRANHO]) {
        await criarUsuario({ id, email: USER_EMAILS[id], senha: senhaHash });
    }
    await criarProjeto(DONO, { id: PROJETO, titulo: "Samba", genero: "SAMBA", audio_guia: AUDIO_DONO });
    await criarProjeto(DONO, { id: PROJETO_DEL, titulo: "Apagado", genero: "SAMBA", audio_guia: AUDIO_DONO, deletedAt: new Date() });
    await criarColaborador(PROJETO, COLAB);
    await criarCamada(PROJETO, AUTOR, { id: CAMADA, audio_url: AUDIO_AUTOR, esta_aprovada: true });
}

/** Troca o áudio da camada e as versões dela (sem passar pelas rotas). */
async function definirAudios(audio_url: string, versoes: string[]) {
    await db.update(t.camada).set({ audio_url, currentVersionId: null });
    await db.delete(t.layerVersion);
    for (const [i, url] of versoes.entries()) {
        await db.insert(t.layerVersion).values({
            camadaId: CAMADA, autorId: AUTOR, audio_url: url, nome_trilha: "Baixo", instrumento_tag: "Baixo", versionNumber: i + 1,
        });
    }
}

const mudarCamada = (dados: Partial<typeof t.camada.$inferInsert>) => db.update(t.camada).set(dados);
const mudarPapel = (papel: "PRODUTOR" | "MUSICO" | "OUVINTE") => db.update(t.colaborador).set({ papel });
const lerCamada = async () => (await db.select().from(t.camada).where(eq(t.camada.id, CAMADA)))[0];
const contarCamadas = () => db.$count(t.camada);

const infraMock = fp(async (fastify: FastifyInstance) => {
    fastify.decorate("storage", {
        uploadAudio: async () => ({ fileUrl: "", path: "" }),
        deleteAudio: async (path: string) => { deletedPaths.push(path); },
        signUrls: async (urls: string[]) => new Map(urls.map(u => [u, u])),
    });
});

let app: FastifyInstance;
let baseUrl: string;
const auth = (id: string) => ({ Authorization: `Bearer ${app.jwt.sign({ id, nome: "User", email: USER_EMAILS[id] ?? "x@example.com" })}` });

// Servidor real + fetch: `app.inject` (light-my-request) no Bun continua executando o handler
// depois que um hook async já respondeu (ERR_HTTP_HEADERS_SENT), o que não ocorre em HTTP real.
async function http(opts: { method: string; url: string; headers?: Record<string, string>; payload?: unknown }) {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    let body: string | undefined;
    if (opts.payload !== undefined) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(opts.payload);
    } else if (opts.method !== "GET") {
        // Rotas DELETE/POST sem body: envia JSON vazio para não falhar no parser.
        headers["content-type"] = "application/json";
        body = "{}";
    }
    const res = await fetch(`${baseUrl}${opts.url}`, { method: opts.method, headers, body });
    const text = await res.text();
    return { statusCode: res.status, body: text, json: () => JSON.parse(text) };
}

beforeAll(async () => {
    senhaHash = await Bun.password.hash("senha-correta");
    app = Fastify();
    app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing" });
    app.register(cookie);
    app.register(bancoPlugin);
    app.register(infraMock);
    app.setErrorHandler(globalErrorHandler);
    for (const plugin of [
        create_Layer, update_layer, delete_layer, rollback_route, post_project, Update_project, del_project, Deletar_user,
        Delete_Colab, list_invite, colaborators, Get_user_with_counts, Get_a_project, search_project,
        Get_projects_user, criar_sugestao, listar_sugestoes, Create_like, Toggle_favorite, cleanup_route, patch_layer_status,
    ]) {
        app.register(plugin as any, { prefix: "/api" });
    }
    await app.ready();
    await app.listen({ port: 0, host: "127.0.0.1" });
    baseUrl = `http://127.0.0.1:${(app.server.address() as any).port}`;
});

afterAll(async () => { await app.close(); });
beforeEach(resetState);

const layerBody = (audio_url = AUDIO_AUTOR) => ({ nome_trilha: "Baixo", audio_url, instrumento_tag: "Baixo", delay_offset: 0, volume_padrao: 1 });

// ---------- Task 2: validação de URL na entrada ----------
describe("Storage - validação de audio_url/audio_guia na entrada", () => {
    it("criar layer com áudio de outro usuário → 400", async () => {
        const res = await http({ method: "POST", url: `/api/layer/${PROJETO}`, headers: auth(COLAB), payload: layerBody(AUDIO_DONO) });
        expect(res.statusCode).toBe(400);
        expect(await contarCamadas()).toBe(1);
    });

    it("criar layer com traversal para o diretório de outro usuário → 400", async () => {
        const res = await http({ method: "POST", url: `/api/layer/${PROJETO}`, headers: auth(COLAB), payload: layerBody(`${PUBLIC_BASE}${COLAB}/../${DONO}/guia.mp3`) });
        expect(res.statusCode).toBe(400);
    });

    it("criar layer com áudio próprio → 201 e sempre pendente", async () => {
        const res = await http({ method: "POST", url: `/api/layer/${PROJETO}`, headers: auth(COLAB), payload: { ...layerBody(audioUrlFor(COLAB, "x.mp3")), esta_aprovada: true } });
        expect(res.statusCode).toBe(201);
        expect(res.json().camada.esta_aprovada).toBe(false);
        const [nova] = await db.select().from(t.camada).where(eq(t.camada.id, res.json().camada.id));
        expect(nova.esta_aprovada).toBe(false);
    });

    it("criar projeto com audio_guia de outro usuário → 400; próprio → 201", async () => {
        const base = { titulo: "Novo", genero: "SAMBA", bpm: 110, escala: "C", descricao: "d" };
        const ruim = await http({ method: "POST", url: "/api/projetos", headers: auth(ESTRANHO), payload: { ...base, audio_guia: AUDIO_DONO } });
        expect(ruim.statusCode).toBe(400);
        const bom = await http({ method: "POST", url: "/api/projetos", headers: auth(ESTRANHO), payload: { ...base, audio_guia: audioUrlFor(ESTRANHO, "g.mp3") } });
        expect(bom.statusCode).toBe(201);
    });

    it("trocar audio_guia: só o dono, e só com arquivo enviado por ele", async () => {
        const novo = audioUrlFor(DONO, "guia2.mp3");
        const colab = await http({ method: "PATCH", url: `/api/projetos/${PROJETO}`, headers: auth(COLAB), payload: { audio_guia: audioUrlFor(COLAB, "g.mp3") } });
        expect(colab.statusCode).toBe(403);
        const alheio = await http({ method: "PATCH", url: `/api/projetos/${PROJETO}`, headers: auth(DONO), payload: { audio_guia: AUDIO_AUTOR } });
        expect(alheio.statusCode).toBe(400);
        const ok = await http({ method: "PATCH", url: `/api/projetos/${PROJETO}`, headers: auth(DONO), payload: { audio_guia: novo } });
        expect(ok.statusCode).toBe(200);
        const [projeto] = await db.select().from(t.projeto).where(eq(t.projeto.id, PROJETO));
        expect(projeto).toMatchObject({ audio_guia: novo, titulo: "Samba", genero: "SAMBA" });
    });

    it("resolveSafeExtension ignora filenames maliciosos", () => {
        expect(resolveSafeExtension("../../x.mp3/../../evil.html", "audio/mpeg")).toBe(".mp3");
        expect(resolveSafeExtension("song.WAV", "audio/mpeg")).toBe(".wav");
        expect(resolveSafeExtension("a/b", "audio/ogg")).toBe(".ogg");
        expect(resolveSafeExtension("semext", "audio/desconhecido")).toBe(".mp3");
    });
});

// ---------- Task 3: deleção segura ----------
describe("Storage - deleção restrita ao diretório do dono do registro", () => {
    it("layer com URL legada de outro usuário: registro removido, arquivo alheio preservado", async () => {
        await definirAudios(AUDIO_DONO, [AUDIO_DONO, `${PUBLIC_BASE}${AUTOR}/../${DONO}/guia.mp3`]);
        const res = await http({ method: "DELETE", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR) });
        expect(res.statusCode).toBe(200);
        expect(deletedPaths).toEqual([]);
    });

    it("layer com URL própria: apaga o arquivo uma única vez", async () => {
        const res = await http({ method: "DELETE", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR) });
        expect(res.statusCode).toBe(200);
        expect(deletedPaths).toEqual([`${AUTOR}/a1.mp3`]);
    });

    it("delete de projeto só apaga arquivos de cada dono", async () => {
        await definirAudios(AUDIO_DONO, []); // autor referenciando arquivo do dono → não apagar via camada
        const res = await http({ method: "DELETE", url: `/api/projetos/${PROJETO}`, headers: auth(DONO), payload: { senha: "senha-correta" } });
        expect(res.statusCode).toBe(202);
        // Só o audio_guia (do dono do projeto) é apagado
        expect(deletedPaths).toEqual([`${DONO}/guia.mp3`]);
    });
});

// ---------- Task 4: permissões de edição/deleção de layer ----------
describe("Layers - quem pode editar/apagar", () => {
    it("colaborador edita layer alheia → 403", async () => {
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(COLAB), payload: layerBody() });
        expect(res.statusCode).toBe(403);
    });

    it("dono do projeto (não autor) edita → 200", async () => {
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(DONO), payload: layerBody() });
        expect(res.statusCode).toBe(200);
    });

    it("autor edita → 200", async () => {
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR), payload: { ...layerBody(), nome_trilha: "Baixo 2" } });
        expect(res.statusCode).toBe(200);
        expect((await lerCamada()).nome_trilha).toBe("Baixo 2");
    });

    it("autor não consegue se auto-aprovar via PUT", async () => {
        await mudarCamada({ esta_aprovada: false });
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR), payload: { ...layerBody(), esta_aprovada: true } });
        expect(res.statusCode).toBe(200);
        expect((await lerCamada()).esta_aprovada).toBe(false);
    });

    it("trocar áudio de layer aprovada → volta a pendente", async () => {
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR), payload: layerBody(AUDIO_AUTOR_2) });
        expect(res.statusCode).toBe(200);
        expect((await lerCamada()).esta_aprovada).toBe(false);
    });

    it("editar sem trocar áudio mantém aprovação", async () => {
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR), payload: { ...layerBody(), nome_trilha: "Outro" } });
        expect(res.statusCode).toBe(200);
        expect((await lerCamada()).esta_aprovada).toBe(true);
    });

    it("autor troca para áudio de outro usuário → 400", async () => {
        const res = await http({ method: "PUT", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR), payload: layerBody(AUDIO_DONO) });
        expect(res.statusCode).toBe(400);
    });

    it("colaborador apaga layer alheia → 403", async () => {
        const res = await http({ method: "DELETE", url: `/api/layer/${CAMADA}`, headers: auth(COLAB) });
        expect(res.statusCode).toBe(403);
    });

    it("dono do projeto apaga layer → 200", async () => {
        const res = await http({ method: "DELETE", url: `/api/layer/${CAMADA}`, headers: auth(DONO) });
        expect(res.statusCode).toBe(200);
    });

    it("layer de projeto soft-deletado → 404", async () => {
        await mudarCamada({ projetoId: PROJETO_DEL });
        const res = await http({ method: "DELETE", url: `/api/layer/${CAMADA}`, headers: auth(AUTOR) });
        expect(res.statusCode).toBe(404);
    });
});

// ---------- Papéis: quem envia e quem aprova camadas ----------
describe("Papéis - enviar e aprovar camadas", () => {
    beforeEach(() => mudarCamada({ esta_aprovada: false }));

    const enviar = (who: string) =>
        http({ method: "POST", url: `/api/layer/${PROJETO}`, headers: auth(who), payload: layerBody(audioUrlFor(who, "x.mp3")) });
    const aprovar = (who: string) =>
        http({ method: "PATCH", url: `/api/layer/${CAMADA}/status`, headers: auth(who), payload: { aprovada: true } });

    it("usuário de fora do projeto não envia camada → 403", async () => {
        const res = await enviar(ESTRANHO);
        expect(res.statusCode).toBe(403);
        expect(await contarCamadas()).toBe(1);
    });

    it("ouvinte não envia camada → 403", async () => {
        await mudarPapel("OUVINTE");
        const res = await enviar(COLAB);
        expect(res.statusCode).toBe(403);
        expect(await contarCamadas()).toBe(1);
    });

    it("dono, produtor e músico enviam camada → 201", async () => {
        expect((await enviar(DONO)).statusCode).toBe(201);
        for (const papel of ["PRODUTOR", "MUSICO"] as const) {
            await mudarPapel(papel);
            expect((await enviar(COLAB)).statusCode).toBe(201);
        }
    });

    it("dono e produtor aprovam → 200", async () => {
        expect((await aprovar(DONO)).statusCode).toBe(200);
        await mudarPapel("PRODUTOR");
        expect((await aprovar(COLAB)).statusCode).toBe(200);
    });

    it("músico, ouvinte e usuário de fora não aprovam → 403", async () => {
        for (const papel of ["MUSICO", "OUVINTE"] as const) {
            await mudarPapel(papel);
            expect((await aprovar(COLAB)).statusCode).toBe(403);
        }
        expect((await aprovar(ESTRANHO)).statusCode).toBe(403);
        expect((await lerCamada()).esta_aprovada).toBe(false);
    });

    it("aprovar camada apagada → 404", async () => {
        await mudarCamada({ deletedAt: new Date() });
        expect((await aprovar(DONO)).statusCode).toBe(404);
    });
});

// ---------- Task 5: criação em projeto deletado + rollback ----------
describe("Layers - criação e rollback", () => {
    it("criar layer em projeto soft-deletado → 404", async () => {
        const res = await http({ method: "POST", url: `/api/layer/${PROJETO_DEL}`, headers: auth(AUTOR), payload: layerBody() });
        expect(res.statusCode).toBe(404);
    });

    // VERSAO é a versão antiga, com outro áudio.
    beforeEach(async () => {
        await db.insert(t.layerVersion).values({
            id: VERSAO, camadaId: CAMADA, autorId: AUTOR, audio_url: AUDIO_AUTOR_2, nome_trilha: "Baixo",
            instrumento_tag: "Baixo", versionNumber: 2,
        });
    });

    it("rollback por autor → 200 e reseta aprovação ao trocar áudio", async () => {
        const res = await http({ method: "POST", url: `/api/layer/${CAMADA}/rollback/${VERSAO}`, headers: auth(AUTOR) });
        expect(res.statusCode).toBe(200);
        expect((await lerCamada()).audio_url).toBe(AUDIO_AUTOR_2);
        expect((await lerCamada()).esta_aprovada).toBe(false);
    });

    it("rollback pelo dono do projeto → 200", async () => {
        const res = await http({ method: "POST", url: `/api/layer/${CAMADA}/rollback/${VERSAO}`, headers: auth(DONO) });
        expect(res.statusCode).toBe(200);
    });

    it("rollback por colaborador ou estranho → 403", async () => {
        for (const who of [COLAB, ESTRANHO]) {
            const res = await http({ method: "POST", url: `/api/layer/${CAMADA}/rollback/${VERSAO}`, headers: auth(who) });
            expect(res.statusCode).toBe(403);
        }
    });
});

// ---------- Task 6: hooks com parâmetro correto ----------
describe("Colaboração - hooks de dono do projeto", () => {
    it("dono remove colaborador → 200; não-dono → 403", async () => {
        const ok = await http({ method: "DELETE", url: `/api/colaboration/${PROJETO}/remove/${COLAB}`, headers: auth(DONO) });
        expect(ok.statusCode).toBe(200);
        const nega = await http({ method: "DELETE", url: `/api/colaboration/${PROJETO}/remove/${COLAB}`, headers: auth(COLAB) });
        expect(nega.statusCode).toBe(403);
    });

    it("dono lista convites do projeto → 200; não-dono → 403", async () => {
        const ok = await http({ method: "GET", url: `/api/colaboration/${PROJETO}/invite`, headers: auth(DONO) });
        expect(ok.statusCode).toBe(200);
        const nega = await http({ method: "GET", url: `/api/colaboration/${PROJETO}/invite`, headers: auth(ESTRANHO) });
        expect(nega.statusCode).toBe(403);
    });
});

// ---------- Task 7: projetos soft-deletados ----------
describe("Projetos soft-deletados ficam inacessíveis", () => {
    it("detalhes → 404", async () => {
        const res = await http({ method: "GET", url: `/api/projetos/${PROJETO_DEL}`, headers: auth(DONO) });
        expect(res.statusCode).toBe(404);
    });

    it("busca não retorna projeto deletado", async () => {
        const res = await http({ method: "GET", url: `/api/search/projects?query=a`, headers: auth(DONO) });
        expect(res.statusCode).toBe(200);
        const ids = res.json().resultados.map((p: any) => p.id);
        expect(ids).toContain(PROJETO);
        expect(ids).not.toContain(PROJETO_DEL);
    });

    it("listagem de projetos do usuário não retorna deletado", async () => {
        const res = await http({ method: "GET", url: `/api/projetos/${DONO}/get`, headers: auth(DONO) });
        expect(res.statusCode).toBe(200);
        const ids = res.json().projetos.map((p: any) => p.id);
        expect(ids).not.toContain(PROJETO_DEL);
    });

    it("sugestões, like e favorito → 404", async () => {
        const reqs = [
            http({ method: "POST", url: `/api/projetos/${PROJETO_DEL}/sugestoes`, headers: auth(ESTRANHO), payload: { titulo: "Ideia", descricao: "Uma ideia" } }),
            http({ method: "GET", url: `/api/projetos/${PROJETO_DEL}/sugestoes`, headers: auth(ESTRANHO) }),
            http({ method: "POST", url: `/api/like/${PROJETO_DEL}`, headers: auth(ESTRANHO) }),
            http({ method: "POST", url: `/api/projetos/favoritos/${PROJETO_DEL}`, headers: auth(ESTRANHO) }),
        ];
        for (const res of await Promise.all(reqs)) {
            expect(res.statusCode).toBe(404);
        }
    });
});

// ---------- Task 8: PII ----------
describe("PII - e-mails", () => {
    it("perfil de terceiro não expõe e-mail; próprio perfil expõe", async () => {
        const terceiro = await http({ method: "GET", url: `/api/usuario/${AUTOR}/completo`, headers: auth(ESTRANHO) });
        expect(terceiro.statusCode).toBe(200);
        expect(terceiro.json().usuario.email).toBeUndefined();

        const proprio = await http({ method: "GET", url: `/api/usuario/${AUTOR}/completo`, headers: auth(AUTOR) });
        expect(proprio.json().usuario.email).toBe(USER_EMAILS[AUTOR]);
    });

    it("lista de colaboradores só mostra e-mail ao dono (e ao próprio colaborador)", async () => {
        const estranho = await http({ method: "GET", url: `/api/colaboration/${PROJETO}`, headers: auth(ESTRANHO) });
        expect(estranho.statusCode).toBe(200);
        expect(estranho.json().colaborators.colaboradores[0].usuario.email).toBeUndefined();

        const dono = await http({ method: "GET", url: `/api/colaboration/${PROJETO}`, headers: auth(DONO) });
        expect(dono.json().colaborators.colaboradores[0].usuario.email).toBe(USER_EMAILS[COLAB]);

        const proprio = await http({ method: "GET", url: `/api/colaboration/${PROJETO}`, headers: auth(COLAB) });
        expect(proprio.json().colaborators.colaboradores[0].usuario.email).toBe(USER_EMAILS[COLAB]);
    });
});

// ---------- Task 9: /cleanup ----------
describe("/cleanup protegido por CLEANUP_SECRET", () => {
    const original = Bun.env.CLEANUP_SECRET;
    afterAll(() => { if (original === undefined) delete Bun.env.CLEANUP_SECRET; else Bun.env.CLEANUP_SECRET = original; });

    it("env ausente → 503", async () => {
        delete Bun.env.CLEANUP_SECRET;
        const res = await http({ method: "POST", url: "/api/cleanup", headers: { "x-cleanup-secret": "qualquer" } });
        expect(res.statusCode).toBe(503);
    });

    it("sem header ou com JWT de usuário → 401", async () => {
        Bun.env.CLEANUP_SECRET = "segredo-de-teste";
        const semHeader = await http({ method: "POST", url: "/api/cleanup", headers: auth(DONO) });
        expect(semHeader.statusCode).toBe(401);
    });

    it("header errado → 401", async () => {
        Bun.env.CLEANUP_SECRET = "segredo-de-teste";
        const res = await http({ method: "POST", url: "/api/cleanup", headers: { "x-cleanup-secret": "errado" } });
        expect(res.statusCode).toBe(401);
    });

    it("header correto → 200", async () => {
        Bun.env.CLEANUP_SECRET = "segredo-de-teste";
        const res = await http({ method: "POST", url: "/api/cleanup", headers: { "x-cleanup-secret": "segredo-de-teste" } });
        expect(res.statusCode).toBe(200);
        expect(res.json().status).toBe("sucesso");
    });
});
