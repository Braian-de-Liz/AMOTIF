import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { autorResumo, primeiro, primeiroOu404 } from "../db/consultas.js";
import { camada, layerBranch, layerVersion, user } from "../db/schema.js";
import type { Db } from "../lib/db.js";
import { ErroHttp } from "../lib/erros.js";
import { aplicarVersao, buscarVersao, conteudoDaVersao, inserirVersao, travarCamada } from "./versionService.js";

const baseVersion = alias(layerVersion, "baseVersion");
const headVersion = alias(layerVersion, "headVersion");

type BranchVersionRow = { id: string; versionNumber: number; createdAt: Date };

function serializarBranchVersion(v: BranchVersionRow) {
    return {
        id: v.id,
        versionNumber: v.versionNumber,
        createdAt: v.createdAt.toISOString()
    };
}

/** Branches da camada com versões e criador; `branchId` restringe a uma só. A principal vem primeiro. */
async function lerBranches(db: Db, camadaId: string, branchId?: string) {
    const linhas = await db.select({
        id: layerBranch.id,
        nome: layerBranch.nome,
        camadaId: layerBranch.camadaId,
        isMain: layerBranch.isMain,
        baseVersion: { id: baseVersion.id, versionNumber: baseVersion.versionNumber, createdAt: baseVersion.createdAt },
        headVersion: { id: headVersion.id, versionNumber: headVersion.versionNumber, createdAt: headVersion.createdAt },
        createdBy: autorResumo,
        createdAt: layerBranch.createdAt,
        updatedAt: layerBranch.updatedAt
    })
        .from(layerBranch)
        .innerJoin(baseVersion, eq(baseVersion.id, layerBranch.baseVersionId))
        .innerJoin(headVersion, eq(headVersion.id, layerBranch.headVersionId))
        .innerJoin(user, eq(user.id, layerBranch.createdById))
        .where(and(eq(layerBranch.camadaId, camadaId), branchId ? eq(layerBranch.id, branchId) : undefined))
        .orderBy(desc(layerBranch.isMain), layerBranch.createdAt);

    return linhas.map((b) => ({
        ...b,
        baseVersion: serializarBranchVersion(b.baseVersion),
        headVersion: serializarBranchVersion(b.headVersion),
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString()
    }));
}

async function buscarBranch(db: Db, camadaId: string, branchId: string) {
    const branch = await primeiro(db.select().from(layerBranch).where(eq(layerBranch.id, branchId)));
    if (!branch || branch.camadaId !== camadaId) throw new ErroHttp(400, "Branch não encontrada nesta camada");
    return branch;
}

async function createBranch(
    db: Db,
    { nome, camadaId, baseVersionId, userId }: { nome: string; camadaId: string; baseVersionId: string; userId: string }
) {
    const branchId = await db.transaction(async (tx) => {
        await travarCamada(tx, camadaId);
        await buscarVersao(tx, camadaId, baseVersionId, "Versão base não encontrada nesta camada");

        const existentes = await tx.select({ nome: layerBranch.nome })
            .from(layerBranch)
            .where(eq(layerBranch.camadaId, camadaId));
        if (existentes.some((b) => b.nome === nome)) {
            throw new ErroHttp(400, "Já existe uma branch com este nome nesta camada");
        }

        const nova = await primeiroOu404(
            tx.insert(layerBranch)
                .values({
                    nome,
                    camadaId,
                    baseVersionId,
                    headVersionId: baseVersionId,
                    isMain: existentes.length === 0,
                    createdById: userId
                })
                .returning({ id: layerBranch.id })
        );
        return nova.id;
    });

    const [branch] = await lerBranches(db, camadaId, branchId);
    return branch;
}

async function createMainBranchIfNotExists(db: Db, camadaId: string, userId: string) {
    const existente = await primeiro(
        db.select({ id: layerBranch.id })
            .from(layerBranch)
            .where(and(eq(layerBranch.camadaId, camadaId), eq(layerBranch.isMain, true)))
    );
    if (existente) return;

    const atual = await primeiro(
        db.select({ currentVersionId: camada.currentVersionId }).from(camada).where(eq(camada.id, camadaId))
    );
    if (!atual?.currentVersionId) {
        throw new ErroHttp(400, "Camada não possui versão atual para criar branch main");
    }

    await db.insert(layerBranch).values({
        nome: "main",
        camadaId,
        baseVersionId: atual.currentVersionId,
        headVersionId: atual.currentVersionId,
        isMain: true,
        createdById: userId
    });
}

async function listBranches(db: Db, camadaId: string) {
    return lerBranches(db, camadaId);
}

async function switchBranch(db: Db, { camadaId, branchId }: { camadaId: string; branchId: string }) {
    return db.transaction(async (tx) => {
        const atual = await travarCamada(tx, camadaId);
        const branch = await buscarBranch(tx, camadaId, branchId);
        const versao = await buscarVersao(tx, camadaId, branch.headVersionId);
        await aplicarVersao(tx, atual, versao);
        return versao;
    });
}

async function mergeBranch(
    db: Db,
    { camadaId, branchId, userId, mensagem }: { camadaId: string; branchId: string; userId: string; mensagem?: string }
) {
    return db.transaction(async (tx) => {
        const atual = await travarCamada(tx, camadaId);
        const branch = await buscarBranch(tx, camadaId, branchId);
        if (branch.isMain) throw new ErroHttp(400, "Não é possível fazer merge na branch principal");

        const principal = await primeiro(
            tx.select({ id: layerBranch.id })
                .from(layerBranch)
                .where(and(eq(layerBranch.camadaId, camadaId), eq(layerBranch.isMain, true)))
        );
        if (!principal) throw new ErroHttp(400, "Branch principal não encontrada");

        const origem = await buscarVersao(tx, camadaId, branch.headVersionId);
        const merge = await inserirVersao(tx, camadaId, userId, {
            ...conteudoDaVersao(origem),
            mensagem: mensagem || `Merge de '${branch.nome}' para main`
        });

        await tx.update(layerBranch).set({ headVersionId: merge.id }).where(eq(layerBranch.id, principal.id));
        await aplicarVersao(tx, atual, merge);

        return merge;
    });
}

async function deleteBranch(db: Db, camadaId: string, branchId: string, userId: string) {
    const branch = await buscarBranch(db, camadaId, branchId);
    if (branch.isMain) throw new ErroHttp(400, "Não é possível excluir a branch principal");

    if (branch.createdById !== userId) {
        const dona = await primeiro(db.select({ userId: camada.userId }).from(camada).where(eq(camada.id, camadaId)));
        if (dona?.userId !== userId) {
            throw new ErroHttp(400, "Apenas o criador da branch ou o dono da camada pode excluí-la");
        }
    }

    await db.delete(layerBranch).where(eq(layerBranch.id, branchId));
}

export { createBranch, listBranches, switchBranch, mergeBranch, deleteBranch, createMainBranchIfNotExists };
