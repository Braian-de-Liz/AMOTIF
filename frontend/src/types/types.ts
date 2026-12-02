import type { PapelColaborador } from '../utility/papeis'

export interface ApiResponse<T = unknown> {
  status: string
  mensagem?: string
}

export interface ApiError {
  status: string
  mensagem: string
}

export interface SearchResults {
  type: 'projetos' | 'usuarios'
  data: unknown[]
}

export interface LoginResponse extends ApiResponse {
  token: string
  usuario: {
    id: string
    email: string
    nome: string
  }
}

export interface Notification {
  id: string
  tipo: string
  lida: boolean
  mensagem: string
  criado_em?: string
  createdAt?: string
  actorId?: string | null
  projetoId?: string | null
  origem?: {
    nome_completo: string
    avatar_url?: string | null
  } | null
}

export interface Convite {
  id: string
  projetoId: string
  projetoTitulo?: string
  email_destinatario?: string
  token_convite: string
  cargo: string
  papel?: PapelColaborador
  remetenteId?: string
  remetenteNome?: string
  mensagem?: string | null
  expira_em: string
}

// Formato de GET /colaboration/:id (colaborators.colaboradores[]).
export interface Colaborador {
  cargo: string | null
  papel: PapelColaborador
  joinedAt: string
  usuario: {
    id: string
    nome_completo: string
    email?: string
    avatar_url?: string | null
  }
}

export interface MuralPost {
  id: string
  conteudo: string
  criado_em: string
  autor: {
    id: string
    nome_completo: string
    avatar_url?: string | null
  }
}

export interface Sugestao {
  id: string
  titulo: string
  descricao: string
  status: 'ABERTA' | 'EM_ANDAMENTO' | 'RESOLVIDA'
  criado_em: string
  atualizado_em: string
  autor: {
    id: string
    nome_completo: string
    avatar_url?: string | null
  }
}
