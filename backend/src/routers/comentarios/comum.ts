// Formato único de comentário devolvido pelas rotas de comentários.
import { eq, type SQL } from "drizzle-orm";
import { autorResumo } from "../../db/consultas.js";
import { comentario, user } from "../../db/schema.js";
import type { Db } from "../../lib/db.js";

function selecionarComentarios(db: Db, condicao: SQL) {
    return db.select({
        id: comentario.id,
        camadaId: comentario.camadaId,
        segundos: comentario.segundos,
        texto: comentario.texto,
        versaoNumero: comentario.versaoNumero,
        resolvido: comentario.resolvido,
        createdAt: comentario.createdAt,
        updatedAt: comentario.updatedAt,
        autor: autorResumo
    })
        .from(comentario)
        .innerJoin(user, eq(user.id, comentario.autorId))
        .where(condicao);
}

type ComentarioRow = Awaited<ReturnType<typeof selecionarComentarios>>[number];

function serializarComentario(c: ComentarioRow) {
    return {
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString()
    };
}

export { selecionarComentarios, serializarComentario };
