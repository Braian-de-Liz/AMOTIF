import { FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { primeiro } from "../db/consultas.js";
import { colaborador, projeto } from "../db/schema.js";

async function verificar_colaborador(request: FastifyRequest, reply: FastifyReply) {
    const { id } = request.params as { id: string };
    const usuarioLogadoId = request.user.id;

    const alvo = await primeiro(
        request.server.db.select({ userId: projeto.userId, deletedAt: projeto.deletedAt })
            .from(projeto)
            .where(eq(projeto.id, id))
    );

    if (!alvo || alvo.deletedAt) {
        return reply.status(404).send({
            status: "erro",
            mensagem: "Projeto não encontrado."
        });
    }

    if (alvo.userId === usuarioLogadoId) {
        return;
    }

    const participacao = await primeiro(
        request.server.db.select({ id: colaborador.id })
            .from(colaborador)
            .where(and(eq(colaborador.userId, usuarioLogadoId), eq(colaborador.projetoId, id)))
    );

    if (!participacao) {
        return reply.status(403).send({
            status: "erro",
            mensagem: "Ação negada: Você não é colaborador deste projeto."
        });
    }
}

export { verificar_colaborador };
