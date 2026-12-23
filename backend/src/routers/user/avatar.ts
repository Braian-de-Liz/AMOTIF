import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { autenticarJWT } from "../../hooks/JWT_verific.js";
import { verificar_permissao } from "../../hooks/verificar_permissao.js";
import { avatar_schema } from "../../schemas/user_schema/avatar_schema.js";
import { eq } from "drizzle-orm";
import { primeiroOu404 } from "../../db/consultas.js";
import { user } from "../../db/schema.js";

function isSafeAvatarUrl(value: string): boolean {
    if (value.startsWith('data:image/jpeg;base64,') || value.startsWith('data:image/png;base64,') || value.startsWith('data:image/webp;base64,')) {
        return true;
    }
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

const Patch_Avatar: FastifyPluginAsyncTypebox = async (Fastify) => {
    Fastify.addHook("onRequest", autenticarJWT);
    Fastify.addHook("preHandler", verificar_permissao);

    Fastify.patch("/usuario/:id/avatar", avatar_schema, async (request, reply) => {
        const { id } = request.params;
        const { avatar_url } = request.body;

        if (request.user.id !== id) {
            return reply.status(403).send({
                status: "erro",
                mensagem: "Sem permissão para editar este perfil."
            });
        }

        const sanitized = avatar_url?.trim() || null;
        if (sanitized !== null && !isSafeAvatarUrl(sanitized)) {
            return reply.status(400).send({
                status: "erro",
                mensagem: "Formato de imagem ou URL inválido."
            });
        }

        await primeiroOu404(
            Fastify.db.update(user).set({ avatar_url: sanitized }).where(eq(user.id, id)).returning({ id: user.id })
        );

        return reply.status(200).send({
            status: "sucesso",
            mensagem: "Foto de perfil atualizada!",
            avatar_url: sanitized
        });
    });
};

export { Patch_Avatar };
