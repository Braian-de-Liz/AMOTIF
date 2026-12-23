import { ErroHttp } from "./erros.js";

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

/** Lê `limit` da query string: 20 por padrão, entre 1 e 100. */
function lerLimite(valor?: string): number {
    return Math.min(Math.max(parseInt(valor ?? "", 10) || LIMITE_PADRAO, 1), LIMITE_MAXIMO);
}

function lerCursorData(valor?: string): Date | undefined {
    if (!valor) return undefined;
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) throw new ErroHttp(400, "Cursor inválido.");
    return data;
}

function lerCursorNumero(valor?: string): number | undefined {
    if (!valor) return undefined;
    if (!/^\d{1,9}$/.test(valor)) throw new ErroHttp(400, "Cursor inválido.");
    return Number(valor);
}

/** Recebe até `limite + 1` linhas e separa a página do cursor da próxima. */
function paginar<T>(linhas: T[], limite: number, cursorDe: (linha: T) => string) {
    const itens = linhas.slice(0, limite);
    return { itens, nextCursor: linhas.length > limite ? cursorDe(itens[itens.length - 1]) : null };
}

export { lerLimite, lerCursorData, lerCursorNumero, paginar };
