import { desc, eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../db/consultas.js";
import { camada, layerVersion } from "../db/schema.js";
import type { Db } from "../lib/db.js";
import { ErroHttp } from "../lib/erros.js";

interface VersionData {
    audio_url: string;
    nome_trilha: string;
    instrumento_tag: string;
    delay_offset: number;
    volume_padrao: number;
    /** null = mesmo BPM do projeto. */
    bpm_original?: number | null;
    transposicao_semitons?: number;
}

interface CreateVersionData extends VersionData {
    mensagem?: string;
    tag?: string;
}

/** Campos que a camada e suas versões têm em comum. */
function conteudoDaVersao(v: VersionData) {
    return {
        audio_url: v.audio_url,
        nome_trilha: v.nome_trilha,
        instrumento_tag: v.instrumento_tag,
        delay_offset: v.delay_offset,
        volume_padrao: v.volume_padrao,
        bpm_original: v.bpm_original ?? null,
        transposicao_semitons: v.transposicao_semitons ?? 0
    };
}

/** Lê a camada travando a linha até o fim da transação, o que serializa a geração de versionNumber. */
async function travarCamada(tx: Db, camadaId: string) {
    const linha = await primeiro(tx.select().from(camada).where(eq(camada.id, camadaId)).for("no key update"));
    if (!linha) throw new ErroHttp(400, "Camada não encontrada");
    return linha;
}

async function buscarVersao(db: Db, camadaId: string, versionId: string, mensagem = "Versão não encontrada nesta camada") {
    const versao = await primeiro(db.select().from(layerVersion).where(eq(layerVersion.id, versionId)));
    if (!versao || versao.camadaId !== camadaId) throw new ErroHttp(400, mensagem);
    return versao;
}

async function getNextVersionNumber(db: Db, camadaId: string): Promise<number> {
    const ultima = await primeiro(
        db.select({ numero: layerVersion.versionNumber })
            .from(layerVersion)
            .where(eq(layerVersion.camadaId, camadaId))
            .orderBy(desc(layerVersion.versionNumber))
            .limit(1)
    );
    return (ultima?.numero ?? 0) + 1;
}

/** Aponta a camada para `versao` e copia o conteúdo dela. */
async function aplicarVersao(
    tx: Db,
    atual: { id: string; audio_url: string; esta_aprovada: boolean },
    versao: VersionData & { id: string }
) {
    // Voltar para um áudio diferente numa camada aprovada exige nova aprovação do dono do projeto.
    const resetAprovacao = atual.esta_aprovada && atual.audio_url !== versao.audio_url;

    await tx.update(camada)
        .set({
            currentVersionId: versao.id,
            ...conteudoDaVersao(versao),
            ...(resetAprovacao ? { esta_aprovada: false } : {})
        })
        .where(eq(camada.id, atual.id));
}

/** Grava uma versão nova e a torna a atual. Chame dentro de uma transação que já travou a camada. */
async function inserirVersao(tx: Db, camadaId: string, userId: string, data: CreateVersionData) {
    const numero = await getNextVersionNumber(tx, camadaId);

    return primeiroOu404(
        tx.insert(layerVersion)
            .values({
                camadaId,
                ...conteudoDaVersao(data),
                versionNumber: numero,
                mensagem: data.mensagem || `Versão ${numero}`,
                tag: data.tag,
                autorId: userId
            })
            .returning()
    );
}

async function createNewVersion(
    db: Db,
    camadaId: string,
    userId: string,
    data: VersionData,
    mensagem?: string,
    tag?: string
) {
    return db.transaction(async (tx) => {
        await travarCamada(tx, camadaId);
        const versao = await inserirVersao(tx, camadaId, userId, { ...data, mensagem, tag });
        await tx.update(camada).set({ currentVersionId: versao.id }).where(eq(camada.id, camadaId));
        return versao;
    });
}

async function createInitialVersion(db: Db, camadaId: string, userId: string, data: VersionData, tag?: string) {
    return createNewVersion(db, camadaId, userId, data, undefined, tag);
}

async function restoreVersionInPlace(db: Db, camadaId: string, versionId: string) {
    return db.transaction(async (tx) => {
        const atual = await travarCamada(tx, camadaId);
        const versao = await buscarVersao(tx, camadaId, versionId);
        await aplicarVersao(tx, atual, versao);
        return versao;
    });
}

async function rollbackToVersion(db: Db, camadaId: string, versionId: string, userId: string) {
    return db.transaction(async (tx) => {
        const atual = await travarCamada(tx, camadaId);
        const alvo = await buscarVersao(tx, camadaId, versionId);
        const nova = await inserirVersao(tx, camadaId, userId, {
            ...conteudoDaVersao(alvo),
            mensagem: `Rollback para versão ${alvo.versionNumber}`
        });
        await aplicarVersao(tx, atual, nova);
        return nova;
    });
}

async function createManualVersion(
    db: Db,
    camadaId: string,
    userId: string,
    data: { mensagem?: string; tag?: string }
) {
    return db.transaction(async (tx) => {
        const atual = await travarCamada(tx, camadaId);
        return createNewVersion(tx, camadaId, userId, conteudoDaVersao(atual), data.mensagem, data.tag);
    });
}

async function updateVersionTag(db: Db, camadaId: string, versionId: string, tag: string | null) {
    await buscarVersao(db, camadaId, versionId);
    return primeiroOu404(db.update(layerVersion).set({ tag }).where(eq(layerVersion.id, versionId)).returning());
}

export {
    createInitialVersion,
    createNewVersion,
    rollbackToVersion,
    restoreVersionInPlace,
    createManualVersion,
    updateVersionTag,
    aplicarVersao,
    buscarVersao,
    conteudoDaVersao,
    inserirVersao,
    travarCamada
};
