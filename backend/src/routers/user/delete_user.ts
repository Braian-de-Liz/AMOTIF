import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { eq } from "drizzle-orm";
import { primeiro } from "../../db/consultas.js";
import { camada, projeto, user } from "../../db/schema.js";
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_permissao } from "../../hooks/verificar_permissao.js";
import { Schema_del_user } from "../../schemas/user_schema/delete_user_schema.js";
import { limite_senha } from "../../lib/rate_limits.js";
import { deleteOwnedAudios } from "../../lib/safe_delete.js";
import { conferirSenha } from "../../lib/senha.js";
import { fecharSessao } from "../../lib/sessao.js";
import { audiosDasCamadas, audiosDosProjetos } from "../../services/audioRefs.js";
import { excluirConta } from "../../services/contaService.js";

const Deletar_user: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_permissao);

    Fastify.delete("/usuario/:id", { ...Schema_del_user, config: limite_senha }, async (request, reply) => {
        const { id } = request.params;
        const { senha } = request.body;

        const conta = await primeiro(Fastify.db.select({ senha: user.senha }).from(user).where(eq(user.id, id)));

        if (!conta) {
            return reply.status(404).send({
                status: 'erro',
                mensagem: 'usuário não encontrado'
            });
        }

        if (!await conferirSenha(senha, conta.senha)) {
            return reply.status(400).send({
                status: 'erro',
                mensagem: 'senha incorreta'
            });
        }

        // Projetos da conta (com as camadas de todos) e camadas da conta em projetos de outras pessoas.
        const refs = [
            ...await audiosDosProjetos(Fastify.db, eq(projeto.userId, id)),
            ...await audiosDasCamadas(Fastify.db, eq(camada.userId, id))
        ];

        await excluirConta(Fastify.db, id);

        // Arquivos só depois do banco (melhor esforço): uma falha no Storage não impede a exclusão da conta.
        // Só apaga arquivos dentro do diretório de quem os enviou (bloqueia URLs forjadas/legadas).
        await deleteOwnedAudios(Fastify, refs);

        fecharSessao(reply);

        return reply.status(202).send({
            status: 'sucesso',
            mensagem: 'usuário deletado com sucesso'
        });
    });
}

export { Deletar_user };
