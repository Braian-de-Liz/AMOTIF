import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { List_invite_schema } from "../../schemas/colaboration/list_invite.js";
import { verificar_dono_projeto } from "../../hooks/verificar_dono_projeto.js";
import { and, desc, eq, lt } from "drizzle-orm";
import { convite } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";

const list_invite: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    // `:id` é o ID do projeto: somente o dono lista os convites pendentes.
    Fastify.addHook("preHandler", verificar_dono_projeto('id'));

    Fastify.get("/colaboration/:id/invite", List_invite_schema, async (request, reply) => {

        const { id } = request.params;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const Check_invites = await Fastify.db.select({
            id: convite.id,
            projetoId: convite.projetoId,
            cargo: convite.cargo,
            email_destinatario: convite.email_destinatario,
            mensagem: convite.mensagem,
            expira_em: convite.expira_em,
            createdAt: convite.createdAt
        })
            .from(convite)
            .where(and(eq(convite.projetoId, id), cursor && lt(convite.createdAt, cursor)))
            .orderBy(desc(convite.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(Check_invites, limit, (linha) => linha.createdAt.toISOString());

        const convites = itens.map(c => ({
            id: c.id,
            projetoId: c.projetoId,
            cargo: c.cargo,
            email_destinatario: c.email_destinatario,
            mensagem: c.mensagem,
            expira_em: c.expira_em.toISOString()
        }));

        return reply.status(200).send({
            status: 'sucesso',
            convites,
            nextCursor
        });
    });
}

export { list_invite };
