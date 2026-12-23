import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { get_notifications_schema } from "../../schemas/notification/get_a_notificarion.schema.js";
import { and, desc, eq } from "drizzle-orm";
import { notification, user } from "../../db/schema.js";

const get_notifications: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/notifications", get_notifications_schema, async (request, reply) => {

        const userId = request.user.id;

        const notificacoes = await Fastify.db.select({
            id: notification.id,
            tipo: notification.tipo,
            mensagem: notification.mensagem,
            lida: notification.lida,
            createdAt: notification.createdAt,
            userId: notification.userId,
            actorId: notification.actorId,
            projetoId: notification.projetoId,
            origem: { nome_completo: user.nome_completo, avatar_url: user.avatar_url }
        })
            .from(notification)
            .leftJoin(user, eq(user.id, notification.actorId))
            .where(and(eq(notification.userId, userId), eq(notification.lida, false)))
            .orderBy(desc(notification.createdAt))
            .limit(50);

        return reply.status(200).send({
            status: "sucesso",
            notificacoes: notificacoes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }))
        });

    });
};

export { get_notifications };
