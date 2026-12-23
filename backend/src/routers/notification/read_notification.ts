import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { read_notification_schema } from "../../schemas/notification/read_notification_schema.js";
import { and, eq } from "drizzle-orm";
import { primeiroOu404 } from "../../db/consultas.js";
import { notification } from "../../db/schema.js";

const read_notification: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.patch("/notifications/:id/read", read_notification_schema, async (request, reply) => {
        const { id } = request.params;
        const userId = request.user.id;

        await primeiroOu404(
            Fastify.db.update(notification)
                .set({ lida: true })
                .where(and(eq(notification.id, id), eq(notification.userId, userId)))
                .returning({ id: notification.id }),
            'Notificação não encontrada'
        );

        return reply.status(200).send({
            status: "sucesso"
        });
    });
};

export { read_notification };
