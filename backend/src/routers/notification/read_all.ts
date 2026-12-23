import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { read_all_notifications_schema } from "../../schemas/notification/read_all_notifications_schema.js";
import { and, eq } from "drizzle-orm";
import { notification } from "../../db/schema.js";

const read_all_notifications: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.patch("/notifications/read-all", read_all_notifications_schema, async (request, reply) => {
        const userId = request.user.id;


        const lidas = await Fastify.db.update(notification)
            .set({ lida: true })
            .where(and(eq(notification.userId, userId), eq(notification.lida, false)))
            .returning({ id: notification.id });

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Todas as notificações foram marcadas como lidas.",
            atualizadas: lidas.length
        });
    });
};

export { read_all_notifications };
