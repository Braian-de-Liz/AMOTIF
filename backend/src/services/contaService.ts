import { and, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import { camada, layerBranch, layerVersion, projeto, user } from "../db/schema.js";
import type { Db } from "../lib/db.js";

/**
 * Exclui a conta e tudo que é dela.
 *
 * As branches apontam para versões com ON DELETE RESTRICT, então precisam sair antes das camadas. Versões e branches
 * que a pessoa criou em camadas de OUTROS passam para o dono da camada: apagá-las destruiria trabalho alheio.
 */
async function excluirConta(db: Db, userId: string) {
    await db.transaction(async (tx) => {
        const camadasQueSaem = tx.select({ id: camada.id })
            .from(camada)
            .innerJoin(projeto, eq(projeto.id, camada.projetoId))
            .where(or(eq(camada.userId, userId), eq(projeto.userId, userId)));

        await tx.delete(layerBranch).where(inArray(layerBranch.camadaId, camadasQueSaem));

        await tx.update(layerVersion)
            .set({ autorId: sql`(select ${camada.userId} from ${camada} where ${camada.id} = ${layerVersion.camadaId})` })
            .where(and(eq(layerVersion.autorId, userId), notInArray(layerVersion.camadaId, camadasQueSaem)));
        await tx.update(layerBranch)
            .set({ createdById: sql`(select ${camada.userId} from ${camada} where ${camada.id} = ${layerBranch.camadaId})` })
            .where(eq(layerBranch.createdById, userId));

        await tx.delete(user).where(eq(user.id, userId));
    });
}

export { excluirConta };
