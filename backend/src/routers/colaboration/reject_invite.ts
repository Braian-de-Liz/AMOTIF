import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { reject_schema_invite } from "../../schemas/colaboration/reject_invite_schema.js";
import { emailIgual } from "../../lib/normalizar_email.js";
import { and, eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { convite, notification, projeto } from "../../db/schema.js";
import { resumoDoErro } from "../../lib/erros.js";

const Reject_Invite: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    // Recusa os convites pendentes deste projeto endereçados ao e-mail de quem está logado.
    // Não mexe em Colaborador: quem já participa do projeto continua participando.
    Fastify.delete("/colaboration/:projetoId/reject", reject_schema_invite, async (request, reply) => {
        const { projetoId } = request.params;
        const userId = request.user.id;

        const recusado = await primeiro(
            // Pode haver convites repetidos para o mesmo e-mail: recusar vale para todos.
            Fastify.db.delete(convite)
                .where(and(eq(convite.projetoId, projetoId), emailIgual(convite.email_destinatario, request.user.email)))
                .returning({ id: convite.id })
        );

        if (!recusado) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Convite não encontrado ou já processado."
            });
        }

        const alvo = await primeiroOu404(
            Fastify.db.select({ userId: projeto.userId, titulo: projeto.titulo })
                .from(projeto)
                .where(eq(projeto.id, projetoId))
        );

        try {
            await Fastify.db.insert(notification).values({
                userId: alvo.userId,
                actorId: userId,
                projetoId,
                tipo: "PROJECT_REJECT",
                mensagem: `${request.user.nome} recusou o convite para o projeto ${alvo.titulo}.`
            });
        } catch (err) {
            Fastify.log.error("Falha ao notificar recusa de convite: " + resumoDoErro(err));
        }

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Convite recusado com sucesso."
        });
    });
}

export { Reject_Invite };
