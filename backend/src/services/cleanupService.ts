import { and, eq, lt } from "drizzle-orm";
import { convite, notification, refreshToken } from "../db/schema.js";
import type { Db } from "../lib/db.js";

const NOTIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function executarLimpeza(db: Db) {
    const agora = new Date();
    const limiteNotificacoes = new Date(agora.getTime() - NOTIFICATION_TTL_MS);

    return db.transaction(async (tx) => {
        const convites = await tx.delete(convite)
            .where(lt(convite.expira_em, agora))
            .returning({ id: convite.id });
        const notificacoes = await tx.delete(notification)
            .where(and(eq(notification.lida, true), lt(notification.createdAt, limiteNotificacoes)))
            .returning({ id: notification.id });
        // Tokens expirados (inclusive os já rotacionados, mantidos até aqui para detectar reuso).
        const tokens = await tx.delete(refreshToken)
            .where(lt(refreshToken.expiresAt, agora))
            .returning({ id: refreshToken.id });

        return {
            convitesRemovidos: convites.length,
            notificacoesRemovidas: notificacoes.length,
            tokensRemovidos: tokens.length
        };
    });
}

export { executarLimpeza };
