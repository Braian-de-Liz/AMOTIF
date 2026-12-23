import type { FastifyReply, FastifyRequest } from "fastify";
import { ORIGENS_PERMITIDAS } from "../lib/config.enviriment.js";

const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"]);

function mesmaOrigem(origem: string, host: string | undefined): boolean {
    try {
        return new URL(origem).host === host;
    } catch {
        return false;
    }
}

/**
 * Proteção contra CSRF. Em produção os cookies são SameSite=None, então o navegador os envia também em requisições
 * disparadas por outros sites; o CORS não impede as que dispensam preflight (upload multipart, POST sem corpo).
 * Clientes que não são navegador não mandam Origin e passam: neles não há cookie de terceiros para explorar.
 */
async function verificar_origem(request: FastifyRequest, reply: FastifyReply) {
    if (METODOS_SEGUROS.has(request.method)) return;

    const origem = request.headers.origin;
    if (!origem || ORIGENS_PERMITIDAS.includes(origem) || mesmaOrigem(origem, request.headers.host)) return;

    return reply.status(403).send({ status: "erro", mensagem: "Origem não permitida." });
}

export { verificar_origem };
