// Taxonomia centralizada de gêneros e instrumentos musicais do AMOTIF.
// Evita duplicação entre formulários, cards, cabeçalho do Estúdio, busca e filtros do Feed.

export interface GeneroOpcao {
    value: string
    label: string
}

export const GENEROS_OPCOES: readonly GeneroOpcao[] = [
    { value: 'ROCK', label: 'Rock' },
    { value: 'POP', label: 'Pop' },
    { value: 'JAZZ', label: 'Jazz' },
    { value: 'BLUES', label: 'Blues' },
    { value: 'FORRO', label: 'Forró' },
    { value: 'METAL', label: 'Metal' },
    { value: 'HIP_HOP', label: 'Hip Hop' },
    { value: 'ELECTRONIC', label: 'Eletrônica' },
    { value: 'CLASSICAL', label: 'Clássica' },
    { value: 'LO_FI', label: 'Lo-Fi' },
    { value: 'INDIE', label: 'Indie' },
    { value: 'SERTANEJO', label: 'Sertanejo' },
    { value: 'SAMBA', label: 'Samba' },
    { value: 'MPB', label: 'MPB' },
    { value: 'COUNTRY', label: 'Country' },
    { value: 'FUNK', label: 'Funk' },
    { value: 'SOUNDTRACK', label: 'Trilha Sonora' },
    { value: 'REGGAE', label: 'Reggae' },
]

const MAPA_GENEROS: Record<string, string> = Object.fromEntries(
    GENEROS_OPCOES.map(g => [g.value, g.label])
)

export function rotuloGenero(genero?: string | null): string {
    if (!genero) return ''
    return MAPA_GENEROS[genero] ?? genero.replace(/_/g, ' ')
}

/** Instrumentos do filtro do Feed (casam sem diferenciar maiúsculas no backend). */
export const INSTRUMENTOS_FEED = [
    'Baixo',
    'Guitarra',
    'Violão',
    'Bateria',
    'Teclado',
    'Vocal',
    'Percussão',
    'Sopros',
] as const

/** Sugestões rápidas para cadastro de perfil e criação de camadas. */
export const INSTRUMENTOS_SUGERIDOS = [
    ...INSTRUMENTOS_FEED,
    'Sintetizador',
    'Cordas',
] as const
