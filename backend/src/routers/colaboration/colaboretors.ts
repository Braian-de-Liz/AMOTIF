import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { schema_colaboretors } from "../../schemas/colaboration/colaboretors_schema.js";
import { eq } from "drizzle-orm";
import { instrumentosDoUsuario, primeiro } from "../../db/consultas.js";
import { colaborador, projeto, user } from "../../db/schema.js";

const colaborators: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);

    Fastify.get("/colaboration/:id", schema_colaboretors, async (request, reply) => {

        const { id } = request.params;
        const usuarioLogadoId = request.user.id;

        const alvo = await primeiro(
            Fastify.db.select({ userId: projeto.userId, deletedAt: projeto.deletedAt })
                .from(projeto)
                .where(eq(projeto.id, id))
        );


        if (!alvo || alvo.deletedAt) {
            Fastify.log.warn("Projeto não encontrado");

            return reply.status(404).send({
                status: "erro",
                mensagem: "Projeto não encontrado"
            });
        }

        // E-mails dos colaboradores só são expostos ao dono do projeto.
        const eDono = alvo.userId === usuarioLogadoId;

        const participantes = await Fastify.db.select({
            cargo: colaborador.cargo,
            papel: colaborador.papel,
            joinedAt: colaborador.joinedAt,
            usuario: {
                id: user.id,
                nome_completo: user.nome_completo,
                avatar_url: user.avatar_url,
                instrumentos: instrumentosDoUsuario,
                email: user.email
            }
        })
            .from(colaborador)
            .innerJoin(user, eq(user.id, colaborador.userId))
            .where(eq(colaborador.projetoId, id))
            .orderBy(colaborador.joinedAt);

        const colaboradores = participantes.map(c => ({
            cargo: c.cargo,
            papel: c.papel,
            joinedAt: c.joinedAt.toISOString(),
            usuario: {
                id: c.usuario.id,
                nome_completo: c.usuario.nome_completo,
                ...(eDono || c.usuario.id === usuarioLogadoId ? { email: c.usuario.email } : {}),
                instrumentos: c.usuario.instrumentos,
                avatar_url: c.usuario.avatar_url
            }
        }));

        return reply.status(200).send({
            status: 'sucesso',
            mensagem: 'colaboradores do projeto encontrados',
            colaborators: { colaboradores }
        })

    });

}

export { colaborators };
