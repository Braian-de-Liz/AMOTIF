import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { deletar_sugestao_schema } from "../../schemas/sugestoes/deletar_sugestao.schema.js";
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { projeto, sugestao } from "../../db/schema.js";

const deletar_sugestao: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.delete("/sugestoes/:id", deletar_sugestao_schema, async (request, reply) => {
        const userId = request.user.id;
        const { id: sugestaoId } = request.params;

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

        const isAutor = alvo.autorId === userId;
        const isDonoProjeto = alvo.donoId === userId;

        if (!isAutor && !isDonoProjeto) {
            return reply.status(403).send({
                status: "error",
                mensagem: "Apenas o autor ou o dono do projeto pode deletar a sugestão"
            });
        }

        await Fastify.db.delete(sugestao).where(eq(sugestao.id, sugestaoId));

        return reply.status(200).send({
            status: "success",
            mensagem: "Sugestão deletada com sucesso"
        });
    });
};

export { deletar_sugestao };
