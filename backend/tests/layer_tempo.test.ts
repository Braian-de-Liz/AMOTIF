import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { audioUrlFor } from "./helpers/storage_env.js";
import Fastify from "fastify";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance } from "fastify";
import { create_Layer } from "../src/routers/layers/create_layer.js";
import { update_layer } from "../src/routers/layers/update_layers.js";
import { Get_a_project } from "../src/routers/projetos/get_project_details.js";
import { rollbackToVersion, restoreVersionInPlace } from "../src/services/versionService.js";
import { and, eq, gt } from "drizzle-orm";
import * as t from "../src/db/schema.js";
import { bancoPlugin, criarCamada, criarProjeto, criarUsuario, db, limparBanco, USUARIO } from "./helpers/banco.js";
import { globalErrorHandler } from "../src/lib/global_Error.js";

const LAYER_ID = "123e4567-e89b-12d3-a456-426614174000";
const PROJ_ID = "223e4567-e89b-12d3-a456-426614174001";
const VERSION_ID = "323e4567-e89b-12d3-a456-426614174002";
const USER_ID = USUARIO;

async function resetState() {
    await limparBanco();
    await criarUsuario({ id: USER_ID, nome_completo: "Maria Flautista" });
    await criarProjeto(USER_ID, { id: PROJ_ID, titulo: "Samba de Verão", bpm: 110, audio_guia: audioUrlFor(USER_ID, "guia.mp3") });
    await criarCamada(PROJ_ID, USER_ID, {
        id: LAYER_ID, audio_url: audioUrlFor(USER_ID), nome_trilha: "Flauta", instrumento_tag: "Flauta", delay_offset: 120,
        volume_padrao: 0.8, bpm_original: 100, esta_aprovada: true,
    }, [
        { id: VERSION_ID, audio_url: audioUrlFor(USER_ID, "antigo.mp3"), delay_offset: 0, volume_padrao: 1, bpm_original: 96, transposicao_semitons: -2 },
        {},
        {},
    ]);
}

const lerCamada = async () => (await db.select().from(t.camada).where(eq(t.camada.id, LAYER_ID)))[0];
/** Versões criadas pelo teste (as três primeiras vêm do resetState). */
const versoesNovas = () => db.select().from(t.layerVersion)
    .where(and(eq(t.layerVersion.camadaId, LAYER_ID), gt(t.layerVersion.versionNumber, 3)));

async function buildApp(): Promise<FastifyInstance> {
    const app = Fastify();
    app.register(fastifyJwt, { secret: "test-secret-key-for-jwt-signing" });
    app.register(bancoPlugin);
    app.setErrorHandler(globalErrorHandler);
    app.register(create_Layer, { prefix: "/api" });
    app.register(update_layer, { prefix: "/api" });
    app.register(Get_a_project, { prefix: "/api" });
    await app.ready();
    return app;
}

describe("Camadas - BPM original e transposição", () => {
    let app: FastifyInstance;
    let auth: { Authorization: string };

    beforeAll(async () => {
        app = await buildApp();
        auth = { Authorization: `Bearer ${app.jwt.sign({ id: USER_ID, nome: "Maria", email: "m@x.com" })}` };
    });

    afterAll(async () => { await app.close(); });

    beforeEach(resetState);

    const corpoBase = () => ({
        nome_trilha: "Flauta",
        audio_url: audioUrlFor(USER_ID),
        instrumento_tag: "Flauta",
    });

    it("POST cria camada com bpm_original e transposição e grava na versão inicial", async () => {
        const res = await app.inject({
            method: "POST",
            url: `/api/layer/${PROJ_ID}`,
            headers: auth,
            payload: { ...corpoBase(), bpm_original: 100, transposicao_semitons: 2 },
        });

        expect(res.statusCode).toBe(201);
        expect(res.json().camada.bpm_original).toBe(100);
        expect(res.json().camada.transposicao_semitons).toBe(2);
        const [inicial] = await db.select().from(t.layerVersion).where(eq(t.layerVersion.camadaId, res.json().camada.id));
        expect(inicial).toMatchObject({ bpm_original: 100, transposicao_semitons: 2, versionNumber: 1 });
    });

    it("POST sem os campos usa null/0", async () => {
        const res = await app.inject({ method: "POST", url: `/api/layer/${PROJ_ID}`, headers: auth, payload: corpoBase() });

        expect(res.statusCode).toBe(201);
        expect(res.json().camada.bpm_original).toBeNull();
        expect(res.json().camada.transposicao_semitons).toBe(0);
    });

    it.each([
        [{ bpm_original: 19 }],
        [{ bpm_original: 301 }],
        [{ bpm_original: 99.5 }],
        [{ transposicao_semitons: 13 }],
        [{ transposicao_semitons: -13 }],
    ])("POST recusa valores fora dos limites %j", async (extra) => {
        const res = await app.inject({ method: "POST", url: `/api/layer/${PROJ_ID}`, headers: auth, payload: { ...corpoBase(), ...extra } });
        expect(res.statusCode).toBe(400);
    });

    it("PUT mudando só o BPM gera versão e mantém a aprovação", async () => {
        const res = await app.inject({
            method: "PUT",
            url: `/api/layer/${LAYER_ID}`,
            headers: auth,
            payload: { ...corpoBase(), bpm_original: 98 },
        });

        expect(res.statusCode).toBe(200);
        const novas = await versoesNovas();
        expect(novas).toHaveLength(1);
        expect(novas[0]).toMatchObject({ bpm_original: 98, transposicao_semitons: 0, delay_offset: 120, volume_padrao: 0.8 });

        expect(await lerCamada()).toMatchObject({ bpm_original: 98, esta_aprovada: true, currentVersionId: novas[0].id });
    });

    it("PUT com bpm_original null volta a seguir o BPM do projeto", async () => {
        await app.inject({ method: "PUT", url: `/api/layer/${LAYER_ID}`, headers: auth, payload: { ...corpoBase(), bpm_original: null } });

        expect((await lerCamada()).bpm_original).toBeNull();
    });

    it("PUT sem os campos mantém os valores atuais e não gera versão", async () => {
        await app.inject({ method: "PUT", url: `/api/layer/${LAYER_ID}`, headers: auth, payload: corpoBase() });

        expect(await versoesNovas()).toHaveLength(0);
        expect(await lerCamada()).toMatchObject({ bpm_original: 100, transposicao_semitons: 0 });
    });

    it("PUT com áudio novo (Aplicar) zera ajuste, usa a mensagem e reseta aprovação", async () => {
        const res = await app.inject({
            method: "PUT",
            url: `/api/layer/${LAYER_ID}`,
            headers: auth,
            payload: {
                ...corpoBase(),
                audio_url: audioUrlFor(USER_ID, "aplicado.mp3"),
                bpm_original: null,
                transposicao_semitons: 0,
                delay_offset: 95,
                mensagem: "Ajuste de tempo 100→110 BPM",
            },
        });

        expect(res.statusCode).toBe(200);
        expect((await versoesNovas())[0]).toMatchObject({
            bpm_original: null,
            transposicao_semitons: 0,
            delay_offset: 95,
            mensagem: "Ajuste de tempo 100→110 BPM",
        });
        expect((await lerCamada()).esta_aprovada).toBe(false);
    });

    it("GET do projeto devolve os campos e a versão atual", async () => {
        const res = await app.inject({ method: "GET", url: `/api/projetos/${PROJ_ID}`, headers: auth });

        expect(res.statusCode).toBe(200);
        const [c] = res.json().projeto.camadas;
        expect(c.bpm_original).toBe(100);
        expect(c.transposicao_semitons).toBe(0);
        expect(c.versaoAtual.numero).toBe(3);
        expect(c.totalVersoes).toBe(3);
    });
});

describe("versionService - restaura BPM e transposição", () => {
    beforeEach(resetState);

    it("rollback copia bpm_original/transposicao para a nova versão e a camada", async () => {
        await rollbackToVersion(db, LAYER_ID, VERSION_ID, USER_ID);

        expect((await versoesNovas())[0]).toMatchObject({ bpm_original: 96, transposicao_semitons: -2 });
        expect(await lerCamada()).toMatchObject({ bpm_original: 96, transposicao_semitons: -2 });
    });

    it("restore in place copia bpm_original/transposicao para a camada", async () => {
        await restoreVersionInPlace(db, LAYER_ID, VERSION_ID);

        expect(await lerCamada()).toMatchObject({ bpm_original: 96, transposicao_semitons: -2 });
    });
});
