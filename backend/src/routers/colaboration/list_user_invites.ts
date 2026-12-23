import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { list_user_invites_schema } from "../../schemas/colaboration/list_user_invites_schema.js";
import { emailIgual } from "../../lib/normalizar_email.js";
import { and, desc, eq, lt } from "drizzle-orm";
import { convite, projeto, user } from "../../db/schema.js";
import { lerCursorData, lerLimite, paginar } from "../../lib/paginacao.js";

const list_user_invites: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/convites", list_user_invites_schema, async (request, reply) => {
        const userEmail = request.user.email;
        const limit = lerLimite(request.query.limit);
        const cursor = lerCursorData(request.query.cursor);

        const convites = await Fastify.db.select({
            id: convite.id,
            projetoId: convite.projetoId,
            projetoTitulo: projeto.titulo,
            remetenteId: convite.remetenteId,
            remetenteNome: user.nome_completo,
            cargo: convite.cargo,
            mensagem: convite.mensagem,
            token_convite: convite.token_convite,
            expira_em: convite.expira_em,
            createdAt: convite.createdAt
        })
            .from(convite)
            .innerJoin(projeto, eq(projeto.id, convite.projetoId))
            .innerJoin(user, eq(user.id, convite.remetenteId))
            .where(and(emailIgual(convite.email_destinatario, userEmail), cursor && lt(convite.createdAt, cursor)))
            .orderBy(desc(convite.createdAt))
            .limit(limit + 1);

        const { itens, nextCursor } = paginar(convites, limit, (linha) => linha.createdAt.toISOString());

        const convitesFormatados = itens.map(({ createdAt, ...c }) => ({ ...c, expira_em: c.expira_em.toISOString() }));

        return reply.status(200).send({
            status: 'sucesso',
            convites: convitesFormatados,
            nextCursor
        });
    });
}

export { list_user_invites };
