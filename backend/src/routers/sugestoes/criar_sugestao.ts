import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { criar_sugestao_schema } from "../../schemas/sugestoes/criar_sugestao.schema.js";
import { eq } from "drizzle-orm";
import { autorResumo, primeiro, primeiroOu404 } from "../../db/consultas.js";
import { projeto, sugestao, user } from "../../db/schema.js";

const criar_sugestao: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.post("/projetos/:id/sugestoes", criar_sugestao_schema, async (request, reply) => {
        const autorId = request.user.id;
        const { id: projetoId } = request.params;
        const { titulo, descricao } = request.body;

        const alvo = await primeiro(
            Fastify.db.select({ deletedAt: projeto.deletedAt }).from(projeto).where(eq(projeto.id, projetoId))
        );

        if (!alvo || alvo.deletedAt) {
            return reply.status(404).send({
                status: "error",
                mensagem: "Projeto não encontrado"
            });
        }

        const nova = await primeiroOu404(
            Fastify.db.insert(sugestao).values({ titulo, descricao, projetoId, autorId }).returning()
        );

        const autor = await primeiroOu404(Fastify.db.select(autorResumo).from(user).where(eq(user.id, autorId)));

        return reply.status(201).send({
            status: "success",
            mensagem: "Sugestão criada com sucesso",
            sugestao: {
                id: nova.id,
                titulo: nova.titulo,
                descricao: nova.descricao,
                status: nova.status,
                autor,
                criado_em: nova.createdAt.toISOString()
            }
        });
    });
};

export { criar_sugestao };
