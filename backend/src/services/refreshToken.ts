import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { primeiro } from "../db/consultas.js";
import { refreshToken, user } from "../db/schema.js";
import type { Db } from "../lib/db.js";
import { REFRESH_TOKEN_MAX_AGE } from "../lib/sessao.js";

// Duas abas renovando ao mesmo tempo apresentam o mesmo token. Dentro dessa janela o segundo uso
// é tratado como corrida legítima; fora dela, como token roubado.
const REUSE_GRACE_MS = 10_000;

type RotateResult =
    | { kind: 'rotated'; token: string; user: { id: string; nome_completo: string; email: string } }
    | { kind: 'concurrent' }
    | { kind: 'invalid' };

/** O banco guarda só o hash: um vazamento da tabela não permite assumir sessões. */
function hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

async function generateRefreshToken(db: Db, userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");

    await db.insert(refreshToken).values({
        token: hashRefreshToken(token),
        userId,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE * 1000)
    });

    return token;
}

async function deleteRefreshToken(db: Db, token: string) {
    await db.delete(refreshToken).where(eq(refreshToken.token, hashRefreshToken(token)));
}

async function deleteRefreshTokensByUser(db: Db, userId: string) {
    await db.delete(refreshToken).where(eq(refreshToken.userId, userId));
}

async function rotateRefreshToken(db: Db, oldToken: string): Promise<RotateResult> {
    return db.transaction(async (tx): Promise<RotateResult> => {
        const record = await primeiro(
            tx.select({
                id: refreshToken.id,
                used: refreshToken.used,
                usedAt: refreshToken.usedAt,
                expiresAt: refreshToken.expiresAt,
                user: { id: user.id, nome_completo: user.nome_completo, email: user.email }
            })
                .from(refreshToken)
                .innerJoin(user, eq(user.id, refreshToken.userId))
                .where(eq(refreshToken.token, hashRefreshToken(oldToken)))
        );

        if (!record) return { kind: 'invalid' };

        if (record.used) {
            const usadoHa = record.usedAt ? Date.now() - record.usedAt.getTime() : Infinity;
            if (usadoHa <= REUSE_GRACE_MS) return { kind: 'concurrent' };

            // Token já rotacionado reapresentado fora da janela: possível roubo, encerra todas as sessões.
            await deleteRefreshTokensByUser(tx, record.user.id);
            return { kind: 'invalid' };
        }

        if (new Date() > record.expiresAt) {
            await tx.delete(refreshToken).where(eq(refreshToken.id, record.id));
            return { kind: 'invalid' };
        }

        // Reivindicação atômica: só uma requisição consegue virar used=true.
        const reivindicado = await tx.update(refreshToken)
            .set({ used: true, usedAt: new Date() })
            .where(and(eq(refreshToken.id, record.id), eq(refreshToken.used, false)))
            .returning({ id: refreshToken.id });
        if (reivindicado.length === 0) return { kind: 'concurrent' };

        return { kind: 'rotated', token: await generateRefreshToken(tx, record.user.id), user: record.user };
    });
}

export { generateRefreshToken, deleteRefreshToken, deleteRefreshTokensByUser, rotateRefreshToken, hashRefreshToken };
export type { RotateResult };
