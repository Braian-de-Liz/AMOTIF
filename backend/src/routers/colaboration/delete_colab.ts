import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { Deletar_Colab_schema } from "../../schemas/colaboration/delete_colab_schema.js";
import { verificar_dono_projeto } from "../../hooks/verificar_dono_projeto.js";
import { and, eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { colaborador, notification } from "../../db/schema.js";
import { resumoDoErro } from "../../lib/erros.js";

const Delete_Colab: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    // A rota usa `:projetoId` (não `:id`).
    Fastify.addHook("preHandler", verificar_dono_projeto('projetoId'));

    Fastify.delete("/colaboration/:projetoId/remove/:userId", Deletar_Colab_schema, async (request, reply) => {

        const { projetoId, userId } = request.params;
        const usuarioLogadoId = request.user.id;

        const colaboracao = await primeiro(
            Fastify.db.delete(colaborador)
                .where(and(eq(colaborador.projetoId, projetoId), eq(colaborador.userId, userId)))
                .returning({ id: colaborador.id })
        );

        if (!colaboracao) {
            return reply.status(404).send({
                status: "erro",
                mensagem: "Colaborador não encontrado neste projeto."
            });
        }

        if (usuarioLogadoId !== userId) {

            await Fastify.db.insert(notification).values({
                userId,
                actorId: usuarioLogadoId,
                tipo: "PROJECT_REJECT",
                mensagem: `Você foi removido de um projeto.`
            }).catch((err: unknown) => {
                Fastify.log.error("Falha ao notificar remoção de colaborador: " + resumoDoErro(err));
            });

        }

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Colaborador removido com sucesso."
        });

    });

}

export { Delete_Colab };
