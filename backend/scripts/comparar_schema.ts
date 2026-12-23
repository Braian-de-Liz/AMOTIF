// Compara a estrutura de dois bancos (somente leitura: consulta apenas o catálogo do Postgres).

export type Consultar = (sql: string) => Promise<Record<string, unknown>[]>;
export type Estrutura = Map<string, string>;

const CONSULTAS: Record<string, string> = {
    enum: `
        SELECT t.typname AS nome, string_agg(e.enumlabel, ',' ORDER BY e.enumlabel) AS def
        FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public' GROUP BY t.typname`,
    coluna: `
        SELECT c.relname || '.' || a.attname AS nome, format_type(a.atttypid, a.atttypmod) AS def
        FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped`,
    nulo: `
        SELECT c.relname || '.' || a.attname AS nome, CASE WHEN a.attnotnull THEN 'NOT NULL' ELSE 'NULL' END AS def
        FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped`,
    default: `
        SELECT c.relname || '.' || a.attname AS nome, pg_get_expr(d.adbin, d.adrelid) AS def
        FROM pg_attrdef d JOIN pg_class c ON c.oid = d.adrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE n.nspname = 'public'`,
    indice: `SELECT indexname AS nome, indexdef AS def FROM pg_indexes WHERE schemaname = 'public'`,
    // contype 'n' (NOT NULL) só existe em versões novas do Postgres e já é coberto por "nulo".
    restricao: `
        SELECT co.conname AS nome, pg_get_constraintdef(co.oid) AS def
        FROM pg_constraint co JOIN pg_namespace n ON n.oid = co.connamespace
        WHERE n.nspname = 'public' AND co.contype IN ('p', 'f', 'u', 'c')`,
};

export async function lerEstrutura(consultar: Consultar): Promise<Estrutura> {
    const estrutura: Estrutura = new Map();
    for (const [tipo, sql] of Object.entries(CONSULTAS)) {
        for (const linha of await consultar(sql)) {
            const nome = String(linha.nome);
            if (nome.startsWith("_prisma_migrations")) continue;
            estrutura.set(`${tipo} ${nome}`, String(linha.def));
        }
    }
    return estrutura;
}

export interface Diferencas {
    faltando: string[];
    diferente: string[];
    sobrando: string[];
}

export function comparar(esperado: Estrutura, atual: Estrutura): Diferencas {
    const d: Diferencas = { faltando: [], diferente: [], sobrando: [] };
    for (const [chave, def] of esperado) {
        const encontrado = atual.get(chave);
        if (encontrado === undefined) d.faltando.push(`${chave}: ${def}`);
        else if (encontrado !== def) d.diferente.push(`${chave}: esperado "${def}", encontrado "${encontrado}"`);
    }
    for (const [chave, def] of atual) {
        if (!esperado.has(chave)) d.sobrando.push(`${chave}: ${def}`);
    }
    return d;
}
