// Emails são comparados sem diferenciar maiúsculas/minúsculas: "Maria@Gmail.com" e "maria@gmail.com" são a mesma pessoa.
// Gravamos sempre a forma normalizada; as buscas ignoram a caixa para continuar achando contas antigas,
// gravadas antes da normalização com maiúsculas.
import type { PgColumn } from "drizzle-orm/pg-core";
import { igualSemCaixa } from "../db/consultas.js";

function normalizarEmail(email: string): string {
    return email.trim().toLowerCase();
}

/** Condição que compara uma coluna de email ignorando maiúsculas/minúsculas. */
function emailIgual(coluna: PgColumn, email: string) {
    return igualSemCaixa(coluna, normalizarEmail(email));
}

export { normalizarEmail, emailIgual };
