import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import {
    preview_invite_link_schema,
    entrar_invite_link_schema
} from "../../schemas/colaboration/invite_link.schema.js";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { colaborador, conviteLink, projeto, user } from "../../db/schema.js";
import { eDuplicado, ErroHttp } from "../../lib/erros.js";

const LINK_ESGOTADO = "Este link de convite expirou ou atingiu o limite de usos.";
const JA_COLABORADOR = "Você já é colaborador deste projeto.";

const join_by_link: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    async function buscarLinkValido(token: string) {
        const link = await primeiro(
            Fastify.db.select({
                id: conviteLink.id,
                projetoId: conviteLink.projetoId,
                cargo: conviteLink.cargo,
                papel: conviteLink.papel,
                max_usos: conviteLink.max_usos,
                usos: conviteLink.usos,
                expira_em: conviteLink.expira_em,
                revogadoEm: conviteLink.revogadoEm,
                projeto: {
                    id: projeto.id,
                    titulo: projeto.titulo,
                    genero: projeto.genero,
                    userId: projeto.userId,
                    deletedAt: projeto.deletedAt
                },
                criadoPor: { nome_completo: user.nome_completo }
            })
                .from(conviteLink)
                .innerJoin(projeto, eq(projeto.id, conviteLink.projetoId))
                .innerJoin(user, eq(user.id, conviteLink.criadoPorId))
                .where(eq(conviteLink.token, token))
        );

        if (!link || link.revogadoEm || link.projeto.deletedAt) {
            return { erro: { codigo: 404 as const, mensagem: "Link de convite não encontrado." } };
        }
        if (link.expira_em <= new Date() || link.usos >= link.max_usos) {
            return { erro: { codigo: 410 as const, mensagem: LINK_ESGOTADO } };
        }
        return { link };
    }

    Fastify.get("/invite-link/:token", preview_invite_link_schema, async (request, reply) => {
        const { link, erro } = await buscarLinkValido(request.params.token);
        if (!link) {
            return reply.status(erro!.codigo).send({ status: "erro", mensagem: erro!.mensagem });
        }

        return reply.status(200).send({
            status: "sucesso",
            projeto: { id: link.projeto.id, titulo: link.projeto.titulo, genero: link.projeto.genero },
            cargo: link.cargo,
            convidado_por: link.criadoPor.nome_completo,
            expira_em: link.expira_em.toISOString()
        });
    });

    Fastify.post("/invite-link/:token", entrar_invite_link_schema, async (request, reply) => {
        const userId = request.user.id;
        const { link, erro } = await buscarLinkValido(request.params.token);
        if (!link) {
            return reply.status(erro!.codigo).send({ status: "erro", mensagem: erro!.mensagem });
        }

        if (link.projeto.userId === userId) {
            return reply.status(409).send({ status: "erro", mensagem: "Você é o dono deste projeto." });
        }

        try {
            await Fastify.db.transaction(async (tx) => {
                const jaColaborador = await primeiro(
                    tx.select({ id: colaborador.id })
                        .from(colaborador)
                        .where(and(eq(colaborador.userId, userId), eq(colaborador.projetoId, link.projetoId)))
                );
                if (jaColaborador) throw new ErroHttp(409, JA_COLABORADOR);

                // O incremento condicional garante que dois acessos simultâneos não passem do limite.
                const consumido = await tx.update(conviteLink)
                    .set({ usos: sql`${conviteLink.usos} + 1` })
                    .where(and(
                        eq(conviteLink.id, link.id),
                        isNull(conviteLink.revogadoEm),
                        gt(conviteLink.expira_em, new Date()),
                        lt(conviteLink.usos, conviteLink.max_usos)
                    ))
                    .returning({ id: conviteLink.id });
                if (consumido.length === 0) throw new ErroHttp(410, LINK_ESGOTADO);

                await tx.insert(colaborador).values({
                    userId,
                    projetoId: link.projetoId,
                    cargo: link.cargo,
                    papel: link.papel
                });
            });
        } catch (err) {
            // Clique duplo: outra requisição do mesmo usuário criou o colaborador primeiro.
            throw eDuplicado(err) ? new ErroHttp(409, JA_COLABORADOR) : err;
        }

        return reply.status(201).send({
            status: "sucesso",
            mensagem: "Bem-vindo ao projeto!",
            projetoId: link.projetoId
        });
    });
};

export { join_by_link };
