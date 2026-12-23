import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { inArray, or } from "drizzle-orm";
import { primeiro, primeiroOu404 } from "../../db/consultas.js";
import { user } from "../../db/schema.js";
import { schema_register } from "../../schemas/user_schema/cadastroUSer_sche.js";
import { encryptCPF, hashCPF, hashesEquivalentes, normalizarCPF } from "../../lib/cpf.js";
import { eDuplicado, ErroHttp } from "../../lib/erros.js";
import { normalizarEmail, emailIgual } from "../../lib/normalizar_email.js";
import { limite_autenticacao } from "../../lib/rate_limits.js";
import { gerarHash } from "../../lib/senha.js";

const JA_CADASTRADO = 'E-mail ou CPF já cadastrado no sistema';

const User_register: FastifyPluginAsyncTypebox = async (Fastify) => {

    Fastify.post("/usuario", { ...schema_register, config: limite_autenticacao }, async (request, reply) => {

        const { nome_completo, senha } = request.body;
        const email = normalizarEmail(request.body.email);
        const cpf = normalizarCPF(request.body.cpf);

        const existente = await primeiro(
            Fastify.db.select({ id: user.id })
                .from(user)
                .where(or(emailIgual(user.email, email), inArray(user.cpf_hash, hashesEquivalentes(cpf))))
                .limit(1)
        );

        if (existente) {
            Fastify.log.warn("Tentativa de cadastro com email/cpf já existente");
            throw new ErroHttp(400, JA_CADASTRADO);
        }

        try {
            const novo = await primeiroOu404(
                Fastify.db.insert(user)
                    .values({
                        nome_completo,
                        email,
                        senha: await gerarHash(senha),
                        cpf: encryptCPF(cpf),
                        cpf_hash: hashCPF(cpf)
                    })
                    .returning({ id: user.id })
            );

            return reply.status(201).send({
                status: 'sucesso',
                mensagem: 'Usuário criado com sucesso',
                userId: novo.id
            });
        } catch (err) {
            // Dois cadastros simultâneos com os mesmos dados: o índice único barra o segundo.
            throw eDuplicado(err) ? new ErroHttp(400, JA_CADASTRADO) : err;
        }
    });
}

export { User_register };
