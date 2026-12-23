import { and, eq, inArray } from "drizzle-orm";
import { favorite, like } from "../db/schema.js";
import type { Db } from "../lib/db.js";

/** Curtidas e favoritos do usuário numa lista de projetos. Devolve uma função projetoId -> marcações. */
async function marcacoesDoUsuario(db: Db, userId: string, projetoIds: string[]) {
    const [curtidos, favoritos] = projetoIds.length === 0 ? [[], []] : await Promise.all([
        db.select({ id: like.projetoId }).from(like)
            .where(and(eq(like.userId, userId), inArray(like.projetoId, projetoIds))),
        db.select({ id: favorite.projetoId }).from(favorite)
            .where(and(eq(favorite.userId, userId), inArray(favorite.projetoId, projetoIds)))
    ]);

    const curtidosSet = new Set(curtidos.map((c) => c.id));
    const favoritosSet = new Set(favoritos.map((f) => f.id));

    return (projetoId: string) => ({
        userHasLiked: curtidosSet.has(projetoId),
        userHasFavorited: favoritosSet.has(projetoId)
    });
}

export { marcacoesDoUsuario };
