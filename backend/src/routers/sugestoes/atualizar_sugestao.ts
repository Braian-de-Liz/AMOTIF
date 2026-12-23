import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { atualizar_sugestao_schema } from "../../schemas/sugestoes/atualizar_sugestao.schema.js";
import { eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { projeto, sugestao } from "../../db/schema.js";

const atualizar_sugestao: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.patch("/sugestoes/:id", atualizar_sugestao_schema, async (request, reply) => {
        const userId = request.user.id;
        const { id: sugestaoId } = request.params;
        const { status } = request.body;

        const alvo = await primeiro(
            Fastify.db.select({ autorId: sugestao.autorId, donoId: projeto.userId })
                .from(sugestao)
                .innerJoin(projeto, eq(projeto.id, sugestao.projetoId))
                .where(eq(sugestao.id, sugestaoId))
        );

        if (!alvo) {
            return reply.status(404).send({
                status: "error",
                mensagem: "Sugestão não encontrada"
            });
        }

        if (alvo.donoId !== userId) {
            return reply.status(403).send({
                status: "error",
                mensagem: "Apenas o dono do projeto pode alterar o status da sugestão"
            });
        }

        const atualizada = await primeiroOu404(
            Fastify.db.update(sugestao).set({ status }).where(eq(sugestao.id, sugestaoId)).returning()
        );

        return reply.status(200).send({
            status: "success",
            mensagem: "Status da sugestão atualizado com sucesso",
            sugestao: {
                id: atualizada.id,
                titulo: atualizada.titulo,
                descricao: atualizada.descricao,
                status: atualizada.status,
                atualizado_em: atualizada.updatedAt.toISOString()
            }
        });
    });
};

export { atualizar_sugestao };
