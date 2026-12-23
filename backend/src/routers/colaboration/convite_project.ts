import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { schema_convite } from "../../schemas/colaboration/schema_convite.js";
import { verificar_dono_projeto } from "../../hooks/verificar_dono_projeto.js";
import { enviarConviteEmail } from "../../services/emailService.js";
import { normalizarEmail } from "../../lib/normalizar_email.js";
import { eq } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { convite, projeto as tProjeto } from "../../db/schema.js";
import { resumoDoErro } from "../../lib/erros.js";

const convite_project: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_dono_projeto());

    Fastify.post("/colaboration/:id/invite", schema_convite, async (request, reply) => {
        const { id } = request.params;
        const { cargo, papel, mensagem } = request.body
        const email_destinatario = normalizarEmail(request.body.email_destinatario)

        const novoConvite = await primeiroOu404(
            Fastify.db.insert(convite)
                .values({
                    projetoId: id,
                    remetenteId: request.user.id,
                    email_destinatario,
                    cargo,
                    papel,
                    mensagem,
                    expira_em: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
                })
                .returning()
        );

        const projeto = await primeiro(
            Fastify.db.select({ titulo: tProjeto.titulo }).from(tProjeto).where(eq(tProjeto.id, id))
        );

        enviarConviteEmail({
            emailDestinatario: email_destinatario,
            nomeRemetente: request.user.nome,
            tituloProjeto: projeto?.titulo || 'Projeto',
            cargo: cargo,
            mensagem: mensagem,
            tokenConvite: novoConvite.token_convite,
            projetoId: id
        }).catch((err) => {
            Fastify.log.error("Erro ao enviar email de convite: " + resumoDoErro(err));
        });

        return reply.status(201).send({
            status: "sucesso",
            mensagem: "Convite criado com sucesso",
            convite: {
                id: novoConvite.id,
                projeto_id: novoConvite.projetoId,
                email_destinatario: novoConvite.email_destinatario,
                token_convite: novoConvite.token_convite,
                expira_em: novoConvite.expira_em.toISOString()
            }
        })
    });
}

export { convite_project };
