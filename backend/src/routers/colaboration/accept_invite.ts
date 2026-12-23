import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { aceitar_convite_schema } from "../../schemas/colaboration/accept_invite.schema.js";
import { normalizarEmail } from "../../lib/normalizar_email.js";
import { and, eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { colaborador, convite } from "../../db/schema.js";

const Accept_invite: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.post("/colaboration/:id/accept", aceitar_convite_schema, async (request, reply) => {
        const { id: projetoId } = request.params;
        const { token_convite } = request.body;
        const userId = request.user.id;

        const conviteExistente = await primeiro(
            Fastify.db.select()
                .from(convite)
                .where(and(eq(convite.token_convite, token_convite), eq(convite.projetoId, projetoId)))
        );

        if (!conviteExistente) {
            return reply.status(404).send({
                status: 'erro',
                mensagem: 'Convite não encontrado para este projeto'
            });
        }

        if (normalizarEmail(conviteExistente.email_destinatario) !== normalizarEmail(request.user.email)) {
            return reply.status(403).send({
                status: 'erro',
                mensagem: 'Este convite não é destinado a você.'
            });
        }

        if (new Date() > conviteExistente.expira_em) {
            return reply.status(410).send({
                status: 'erro',
                mensagem: 'Este convite já expirou'
            });
        }

        const jaColaborador = await primeiro(
            Fastify.db.select({ id: colaborador.id })
                .from(colaborador)
                .where(and(eq(colaborador.userId, userId), eq(colaborador.projetoId, projetoId)))
        );

        if (jaColaborador) {
            return reply.status(409).send({
                status: 'erro',
                mensagem: 'Você já é colaborador deste projeto.'
            });
        }

        await Fastify.db.transaction(async (tx) => {
            // Apagar primeiro garante uso único: numa corrida, a segunda requisição não encontra mais o convite.
            await primeiroOu404(
                tx.delete(convite).where(eq(convite.id, conviteExistente.id)).returning({ id: convite.id }),
                'Convite não encontrado para este projeto'
            );
            await tx.insert(colaborador).values({
                userId,
                projetoId,
                cargo: conviteExistente.cargo,
                papel: conviteExistente.papel
            });
        });

        return reply.status(201).send({
            status: 'sucesso',
            mensagem: 'Convite aceito com sucesso! Bem-vindo ao projeto.',
            projetoId: projetoId
        });

    });
}

export { Accept_invite };
