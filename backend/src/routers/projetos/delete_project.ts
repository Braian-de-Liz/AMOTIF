import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_dono_projeto } from "../../hooks/verificar_dono_projeto.js";
import { Schema_del_project } from "../../schemas/projetos/del_project.schema.js";
import { deleteOwnedAudios } from "../../lib/safe_delete.js";
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { projeto, user } from "../../db/schema.js";
import { audiosDosProjetos } from "../../services/audioRefs.js";
import { conferirSenha } from "../../lib/senha.js";
import { limite_senha } from "../../lib/rate_limits.js";

const del_project: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_dono_projeto());

    Fastify.delete("/projetos/:id", { ...Schema_del_project, config: limite_senha }, async (request, reply) => {

        const { id } = request.params;
        const { senha } = request.body;
        const usuarioLogadoId = request.user.id;

        const conta = await primeiro(
            Fastify.db.select({ senha: user.senha }).from(user).where(eq(user.id, usuarioLogadoId))
        );

        if (!conta) {
            return reply.status(404).send({ status: 'erro', mensagem: "Usuário não encontrado" });
        }

        const check_password = await conferirSenha(senha, conta.senha);

        if (!check_password) {
            Fastify.log.error("erro au autenticar senha");

            return reply.status(400).send({
                status: 'erro',
                mensagem: "Senha incorreta"
            });
        }

        const refs = await audiosDosProjetos(Fastify.db, eq(projeto.id, id));

        await Fastify.db.update(projeto).set({ deletedAt: new Date() }).where(eq(projeto.id, id));

        // Arquivos só depois do banco: uma falha no Storage não deixa o projeto ativo com parte dos áudios apagada.
        // Só apaga arquivos dentro do diretório de quem os enviou (bloqueia URLs forjadas/legadas).
        await deleteOwnedAudios(Fastify, refs);

        return reply.status(202).send({
            status: "sucesso",
            mensagem: "Projeto deletado"
        });

    });
}

export { del_project };
