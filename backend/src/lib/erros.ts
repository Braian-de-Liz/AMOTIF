// Erros esperados (viram resposta HTTP) e leitura segura dos erros do banco.
import { SQL } from "bun";
import { DrizzleQueryError } from "drizzle-orm";

/** Erro previsto pela regra de negócio: a mensagem pode ser mostrada ao cliente. */
class ErroHttp extends Error {
    constructor(public statusCode: number, message: string) {
        super(message);
        this.name = "ErroHttp";
    }
}

interface ErroDoBanco {
    /** SQLSTATE do Postgres (ex.: 23505) ou código do driver; null quando a falha foi de conexão. */
    codigo: string | null;
    restricao?: string;
    tabela?: string;
}

const SQLSTATE = /^[0-9A-Z]{5}$/;
const FALHA_DE_CONEXAO = /CONNECTION|TIMEOUT|TLS|CHANNEL_BINDING/;

/** Identifica um erro vindo do banco, mesmo encapsulado pelo Drizzle; null se não for do banco. */
function erroDoBanco(err: unknown): ErroDoBanco | null {
    let atual: any = err;
    let veioDoBanco = false;

    for (let i = 0; atual && i < 5; i++) {
        // O Bun.sql põe o SQLSTATE em `errno`; o PGlite, usado nos testes, em `code`.
        // `severity` só existe nos erros do Postgres; evita confundir com códigos de outras bibliotecas.
        const sqlstate = [atual.errno, atual.code].find((c) => typeof c === "string" && SQLSTATE.test(c));
        if (sqlstate && atual.severity) {
            return { codigo: sqlstate, restricao: atual.constraint, tabela: atual.table };
        }
        // Erro do próprio driver (ERR_POSTGRES_*), sem resposta do servidor.
        if (atual instanceof SQL.PostgresError) {
            return { codigo: FALHA_DE_CONEXAO.test(atual.code) ? null : atual.code };
        }
        if (atual instanceof DrizzleQueryError) veioDoBanco = true;
        atual = atual.cause;
    }

    return veioDoBanco ? { codigo: null } : null;
}

function eDuplicado(err: unknown): boolean {
    return erroDoBanco(err)?.codigo === "23505";
}

/**
 * Texto para log. A mensagem do Drizzle inclui os parâmetros da consulta (hash de senha, e-mail, tokens),
 * por isso erros do banco são reduzidos a código, tabela e restrição.
 */
function resumoDoErro(err: unknown): string {
    const banco = erroDoBanco(err);
    if (banco) {
        const partes = [banco.codigo ?? "falha de conexão", banco.tabela, banco.restricao].filter(Boolean);
        return `erro do banco (${partes.join(", ")})`;
    }
    if (err instanceof Error) {
        const codigo = (err as { code?: unknown }).code;
        return typeof codigo === "string" ? `${err.name} ${codigo}` : `${err.name}: ${err.message}`;
    }
    return "erro desconhecido";
}

export { ErroHttp, erroDoBanco, eDuplicado, resumoDoErro, type ErroDoBanco };
