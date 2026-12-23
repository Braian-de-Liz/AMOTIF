import { eq, type SQL } from "drizzle-orm";
import { camada, layerVersion, projeto } from "../db/schema.js";
import type { Db } from "../lib/db.js";
import type { AudioRef } from "../lib/safe_delete.js";

/** Áudios das camadas selecionadas e de todas as suas versões. A condição pode usar `camada` e `projeto`. */
async function audiosDasCamadas(db: Db, condicao: SQL | undefined): Promise<AudioRef[]> {
    const [camadas, versoes] = await Promise.all([
        db.select({ url: camada.audio_url, ownerId: camada.userId })
            .from(camada)
            .innerJoin(projeto, eq(projeto.id, camada.projetoId))
            .where(condicao),
        db.select({ url: layerVersion.audio_url, ownerId: layerVersion.autorId })
            .from(layerVersion)
            .innerJoin(camada, eq(camada.id, layerVersion.camadaId))
            .innerJoin(projeto, eq(projeto.id, camada.projetoId))
            .where(condicao)
    ]);
    return [...versoes, ...camadas];
}

/** Áudio guia dos projetos selecionados e áudios de todas as suas camadas. */
async function audiosDosProjetos(db: Db, condicao: SQL): Promise<AudioRef[]> {
    const [guias, camadas] = await Promise.all([
        db.select({ url: projeto.audio_guia, ownerId: projeto.userId }).from(projeto).where(condicao),
        audiosDasCamadas(db, condicao)
    ]);
    return [...guias, ...camadas];
}

export { audiosDasCamadas, audiosDosProjetos };
