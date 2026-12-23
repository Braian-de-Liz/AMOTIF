// Pedaços de consulta reutilizados pelas rotas.
import { and, eq, ilike, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { ErroHttp } from "../lib/erros.js";
import { camada, colaborador, follows, like, projeto, user } from "./schema.js";

/** Primeira linha da consulta, ou undefined. */
async function primeiro<T>(consulta: PromiseLike<T[]>): Promise<T | undefined> {
    return (await consulta)[0];
}

/** Primeira linha, ou 404. Use em UPDATE/DELETE com `.returning()`: sem linha afetada, o registro não existe. */
async function primeiroOu404<T>(consulta: PromiseLike<T[]>, mensagem = "Recurso não encontrado."): Promise<T> {
    const linha = await primeiro(consulta);
    if (linha === undefined) throw new ErroHttp(404, mensagem);
    return linha;
}

/** Subconsulta de contagem. `condicao` deve ligar `tabela` à consulta externa. */
function contar(tabela: PgTable, condicao: SQL) {
    return sql<number>`(select count(*)::int from ${tabela} where ${condicao})`.mapWith(Number);
}

function existe(tabela: PgTable, condicao: SQL | undefined) {
    return sql<boolean>`exists (select 1 from ${tabela} where ${condicao})`;
}

/** Igualdade de texto sem diferenciar maiúsculas (sem curingas, ao contrário de ILIKE). */
function igualSemCaixa(coluna: PgColumn, valor: string): SQL {
    return sql`lower(${coluna}) = lower(${valor})`;
}

/** "Contém", sem diferenciar maiúsculas; `%` e `_` digitados pelo usuário são texto comum. */
function contem(coluna: PgColumn, termo: string): SQL {
    return ilike(coluna, `%${termo.replace(/[\\%_]/g, "\\$&")}%`);
}

/**
 * Página seguinte numa lista ordenada por (createdAt, id) decrescente, a partir do id do último item visto.
 * Se o item do cursor não existir mais, a página vem vazia.
 */
function depoisDoCursor(tabela: PgTable & { id: PgColumn; createdAt: PgColumn }, cursorId: string): SQL {
    return sql`(${tabela.createdAt}, ${tabela.id}) < (select ${tabela.createdAt}, ${tabela.id} from ${tabela} where ${tabela.id} = ${cursorId})`;
}

const autorResumo = { id: user.id, nome_completo: user.nome_completo, avatar_url: user.avatar_url };

/** Contas antigas têm `instrumentos` NULL; a API sempre devolve lista. */
const instrumentosDoUsuario = sql<string[]>`coalesce(${user.instrumentos}, '{}')`.mapWith(user.instrumentos);

const totalSeguidores = contar(follows, eq(follows.followingId, user.id));
const totalSeguindo = contar(follows, eq(follows.followerId, user.id));

/** Se `usuarioId` segue o usuário da consulta externa. */
const seguidoPor = (usuarioId: string) =>
    existe(follows, and(eq(follows.followerId, usuarioId), eq(follows.followingId, user.id)));

const totalCamadas = contar(camada, eq(camada.projetoId, projeto.id));
const totalColaboradores = contar(colaborador, eq(colaborador.projetoId, projeto.id));
const totalLikes = contar(like, eq(like.projetoId, projeto.id));

export {
    primeiro, primeiroOu404, contar, existe, igualSemCaixa, depoisDoCursor, contem, autorResumo, instrumentosDoUsuario,
    totalSeguidores, totalSeguindo, seguidoPor, totalCamadas, totalColaboradores, totalLikes
};
