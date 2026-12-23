import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { erroDoBanco, resumoDoErro, type ErroDoBanco } from "./erros.js";

const INDISPONIVEL = { status: 503, mensagem: "Serviço de banco de dados indisponível no momento." };

const respostaPorCodigo: Record<string, { status: number; mensagem: string }> = {
    "23505": { status: 409, mensagem: "Conflito: valor único já existe." },
    "23503": { status: 400, mensagem: "Referência a um registro que não existe." },
    "23502": { status: 400, mensagem: "Valor ausente para campo obrigatório." },
    "22001": { status: 400, mensagem: "Valor muito longo para o campo." },
    "22003": { status: 400, mensagem: "Valor fora da faixa permitida." },
    "22P02": { status: 400, mensagem: "Valor inválido para o campo." },
    "40001": { status: 409, mensagem: "Conflito com outra operação simultânea. Tente novamente." },
    "40P01": { status: 409, mensagem: "Conflito com outra operação simultânea. Tente novamente." },
};

function respostaDoBanco({ codigo }: ErroDoBanco) {
    // Classe 08: conexão; 53: recursos esgotados; 57P: servidor desligando ou reiniciando.
    if (codigo === null || /^(08|53|57P)/.test(codigo)) return INDISPONIVEL;
    return respostaPorCodigo[codigo] ?? null;
}

const globalErrorHandler = async (
    error: FastifyError,
    request: FastifyRequest,
    reply: FastifyReply
): Promise<void> => {
    if (reply.sent) return;

    // Erros do banco carregam a consulta e os parâmetros: nunca vão inteiros para o log nem para o cliente.
    const banco = erroDoBanco(error);
    if (banco) {
        request.log.error(resumoDoErro(error));
        const resposta = respostaDoBanco(banco);
        if (resposta) {
            return reply.status(resposta.status).send({ status: "erro", mensagem: resposta.mensagem });
        }
    } else if (error.statusCode && error.statusCode < 500) {
        request.log.warn(error, "Erro do cliente");
    } else {
        request.log.error(error, "Erro interno do servidor");
    }

    if (error.validation) {
        return reply.status(400).send({
            status: "erro",
            mensagem: "Erro de validação dos dados enviados",
            erros: error.validation,
        });
    }

    if (!banco && error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
        return reply.status(error.statusCode).send({
            status: "erro",
            mensagem: error.message || "Erro na requisição",
            codigo: error.code,
        });
    }

    return reply.status(500).send({
        status: "erro",
        mensagem: "Erro interno no servidor. Tente novamente mais tarde.",
    });
};

export { globalErrorHandler };
