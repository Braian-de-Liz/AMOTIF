// Fonte da verdade do banco. Nomes de tabelas, colunas, índices e chaves são os mesmos criados na época do Prisma:
// mudar qualquer um deles gera migration.
//
// `id`, `token_convite` e `updatedAt` não têm default no banco: quem gera o valor é a aplicação ($defaultFn/$onUpdateFn).
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
    boolean, doublePrecision, foreignKey, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp,
    uniqueIndex, uuid, type AnyPgColumn, type PgTableExtraConfigValue
} from "drizzle-orm/pg-core";

const agora = () => new Date();

const id = () => uuid("id").primaryKey().$defaultFn(() => randomUUID());
const data = (nome: string) => timestamp(nome, { precision: 3, mode: "date" });
// O valor vem da aplicação (sempre UTC); o default do banco só vale para inserts feitos à mão.
const criadoEm = (nome = "createdAt") => data(nome).default(sql`CURRENT_TIMESTAMP`).$defaultFn(agora).notNull();
const atualizadoEm = () => data("updatedAt").$defaultFn(agora).$onUpdateFn(agora).notNull();

type AoApagar = "cascade" | "restrict" | "set null";

function fk(name: string, coluna: AnyPgColumn, alvo: AnyPgColumn, aoApagar: AoApagar = "cascade") {
    return foreignKey({ name, columns: [coluna], foreignColumns: [alvo] }).onDelete(aoApagar).onUpdate("cascade");
}

export const sugestaoStatus = pgEnum("SugestaoStatus", ["ABERTA", "EM_ANDAMENTO", "RESOLVIDA"]);
export const statusProjeto = pgEnum("StatusProjeto", ["IDEIA", "EM_GRAVACAO", "EM_MIXAGEM", "FINALIZADO"]);
export const papelColaborador = pgEnum("PapelColaborador", ["PRODUTOR", "MUSICO", "OUVINTE"]);
export const musicGenre = pgEnum("MusicGenre", [
    "ROCK", "POP", "JAZZ", "BLUES", "FORRO", "METAL", "HIP_HOP", "ELECTRONIC", "CLASSICAL", "LO_FI", "INDIE",
    "SERTANEJO", "SAMBA", "MPB", "COUNTRY", "FUNK", "SOUNDTRACK", "REGGAE"
]);
export const notificationType = pgEnum("NotificationType", [
    "INVITE_RECEIVED", "INVITE_ACCEPTED", "NEW_LAYER", "LAYER_APPROVED", "PROJECT_REJECT", "NEW_FOLLOWER",
    "PROJECT_RELEASED", "NEW_LIKE", "NEW_COMMENT"
]);

export const user = pgTable("User", {
    id: id(),
    nome_completo: text("nome_completo").notNull(),
    email: text("email").notNull(),
    senha: text("senha").notNull(),
    cpf: text("cpf").notNull(),
    cpf_hash: text("cpf_hash"),
    bio: text("bio"),
    // Aceita NULL em contas antigas: leia com `instrumentosDoUsuario` (db/consultas.ts).
    instrumentos: text("instrumentos").array().$defaultFn(() => []),
    avatar_url: text("avatar_url"),
    createdAt: criadoEm(),
    updatedAt: atualizadoEm(),
    deletedAt: data("deletedAt"),
}, (t) => [
    uniqueIndex("User_email_key").on(t.email),
    uniqueIndex("User_cpf_hash_key").on(t.cpf_hash),
]);

export const refreshToken = pgTable("RefreshToken", {
    id: id(),
    // SHA-256 do token; o valor original só existe no cookie do usuário.
    token: text("token").notNull(),
    userId: uuid("userId").notNull(),
    expiresAt: data("expiresAt").notNull(),
    used: boolean("used").default(false).notNull(),
    usedAt: data("usedAt"),
    createdAt: criadoEm(),
}, (t) => [
    uniqueIndex("RefreshToken_token_key").on(t.token),
    index("RefreshToken_userId_idx").on(t.userId),
    index("RefreshToken_token_idx").on(t.token),
    index("RefreshToken_expiresAt_idx").on(t.expiresAt),
    fk("RefreshToken_userId_fkey", t.userId, user.id),
]);

export const follows = pgTable("Follows", {
    followerId: uuid("followerId").notNull(),
    followingId: uuid("followingId").notNull(),
    createdAt: criadoEm(),
}, (t) => [
    primaryKey({ name: "Follows_pkey", columns: [t.followerId, t.followingId] }),
    index("Follows_followerId_idx").on(t.followerId),
    index("Follows_followingId_idx").on(t.followingId),
    fk("Follows_followerId_fkey", t.followerId, user.id),
    fk("Follows_followingId_fkey", t.followingId, user.id),
]);

export const projeto = pgTable("Projeto", {
    id: id(),
    titulo: text("titulo").notNull(),
    genero: musicGenre("genero").notNull(),
    bpm: integer("bpm").default(120).notNull(),
    escala: text("escala"),
    descricao: text("descricao"),
    audio_guia: text("audio_guia").notNull(),
    audio_metadata: jsonb("audio_metadata"),
    status: statusProjeto("status").default("IDEIA").notNull(),
    userId: uuid("userId").notNull(),
    createdAt: criadoEm(),
    updatedAt: atualizadoEm(),
    deletedAt: data("deletedAt"),
}, (t) => [
    index("Projeto_userId_createdAt_idx").on(t.userId, t.createdAt.desc().nullsFirst()),
    index("Projeto_createdAt_genero_idx").on(t.createdAt, t.genero),
    index("Projeto_genero_idx").on(t.genero),
    index("Projeto_userId_deletedAt_idx").on(t.userId, t.deletedAt),
    index("Projeto_deletedAt_createdAt_id_idx").on(t.deletedAt, t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst()),
    index("Projeto_deletedAt_genero_createdAt_id_idx").on(t.deletedAt, t.genero, t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst()),
    fk("Projeto_userId_fkey", t.userId, user.id),
]);

export const sugestao = pgTable("Sugestao", {
    id: id(),
    titulo: text("titulo").notNull(),
    descricao: text("descricao").notNull(),
    status: sugestaoStatus("status").default("ABERTA").notNull(),
    createdAt: criadoEm(),
    updatedAt: atualizadoEm(),
    projetoId: uuid("projetoId").notNull(),
    autorId: uuid("autorId").notNull(),
}, (t) => [
    index("Sugestao_projetoId_idx").on(t.projetoId),
    index("Sugestao_autorId_idx").on(t.autorId),
    index("Sugestao_status_idx").on(t.status),
    fk("Sugestao_projetoId_fkey", t.projetoId, projeto.id),
    fk("Sugestao_autorId_fkey", t.autorId, user.id),
]);

export const muralPost = pgTable("MuralPost", {
    id: id(),
    conteudo: text("conteudo").notNull(),
    createdAt: criadoEm(),
    projetoId: uuid("projetoId").notNull(),
    autorId: uuid("autorId").notNull(),
}, (t) => [
    index("MuralPost_projetoId_idx").on(t.projetoId),
    index("MuralPost_autorId_idx").on(t.autorId),
    fk("MuralPost_projetoId_fkey", t.projetoId, projeto.id),
    fk("MuralPost_autorId_fkey", t.autorId, user.id),
]);

export const convite = pgTable("Convite", {
    id: id(),
    projetoId: uuid("projetoId").notNull(),
    remetenteId: uuid("remetenteId").notNull(),
    email_destinatario: text("email_destinatario").notNull(),
    cargo: text("cargo").default("membro").notNull(),
    papel: papelColaborador("papel").default("MUSICO").notNull(),
    mensagem: text("mensagem"),
    token_convite: text("token_convite").$defaultFn(() => randomUUID()).notNull(),
    expira_em: data("expira_em").notNull(),
    createdAt: criadoEm(),
}, (t) => [
    uniqueIndex("Convite_token_convite_key").on(t.token_convite),
    index("Convite_projetoId_idx").on(t.projetoId),
    index("Convite_remetenteId_idx").on(t.remetenteId),
    index("Convite_email_destinatario_idx").on(t.email_destinatario),
    fk("Convite_projetoId_fkey", t.projetoId, projeto.id),
    fk("Convite_remetenteId_fkey", t.remetenteId, user.id),
]);

// Link de convite reutilizável: qualquer usuário logado entra até atingir max_usos ou expirar.
export const conviteLink = pgTable("ConviteLink", {
    id: id(),
    projetoId: uuid("projetoId").notNull(),
    criadoPorId: uuid("criadoPorId").notNull(),
    token: text("token").notNull(),
    cargo: text("cargo").default("membro").notNull(),
    papel: papelColaborador("papel").default("MUSICO").notNull(),
    max_usos: integer("max_usos").notNull(),
    usos: integer("usos").default(0).notNull(),
    expira_em: data("expira_em").notNull(),
    revogadoEm: data("revogadoEm"),
    createdAt: criadoEm(),
}, (t) => [
    uniqueIndex("ConviteLink_token_key").on(t.token),
    index("ConviteLink_projetoId_idx").on(t.projetoId),
    index("ConviteLink_criadoPorId_idx").on(t.criadoPorId),
    fk("ConviteLink_projetoId_fkey", t.projetoId, projeto.id),
    fk("ConviteLink_criadoPorId_fkey", t.criadoPorId, user.id),
]);

export const colaborador = pgTable("Colaborador", {
    id: id(),
    userId: uuid("userId").notNull(),
    projetoId: uuid("projetoId").notNull(),
    cargo: text("cargo").default("membro").notNull(),
    papel: papelColaborador("papel").default("MUSICO").notNull(),
    joinedAt: criadoEm("joinedAt"),
}, (t) => [
    index("Colaborador_projetoId_idx").on(t.projetoId),
    index("Colaborador_userId_idx").on(t.userId),
    uniqueIndex("Colaborador_userId_projetoId_key").on(t.userId, t.projetoId),
    fk("Colaborador_userId_fkey", t.userId, user.id),
    fk("Colaborador_projetoId_fkey", t.projetoId, projeto.id),
]);

export const camada = pgTable("Camada", {
    id: id(),
    nome_trilha: text("nome_trilha").notNull(),
    audio_url: text("audio_url").notNull(),
    instrumento_tag: text("instrumento_tag").notNull(),
    delay_offset: integer("delay_offset").default(0).notNull(),
    volume_padrao: doublePrecision("volume_padrao").default(sql`1.0`).notNull(),
    esta_aprovada: boolean("esta_aprovada").default(false).notNull(),
    duracao_ms: integer("duracao_ms"),
    formato_audio: text("formato_audio").default("mp3").notNull(),
    // Ajuste de tempo/tom na reprodução: bpm_original null = mesmo BPM do projeto.
    bpm_original: integer("bpm_original"),
    transposicao_semitons: integer("transposicao_semitons").default(0).notNull(),
    projetoId: uuid("projetoId").notNull(),
    userId: uuid("userId").notNull(),
    deletedAt: data("deletedAt"),
    currentVersionId: uuid("currentVersionId"),
    createdAt: criadoEm(),
}, (t): PgTableExtraConfigValue[] => [
    uniqueIndex("Camada_currentVersionId_key").on(t.currentVersionId),
    index("Camada_projetoId_instrumento_tag_esta_aprovada_idx").on(t.projetoId, t.instrumento_tag, t.esta_aprovada),
    index("Camada_projetoId_esta_aprovada_idx").on(t.projetoId, t.esta_aprovada),
    index("Camada_userId_idx").on(t.userId),
    index("Camada_createdAt_idx").on(t.createdAt),
    fk("Camada_projetoId_fkey", t.projetoId, projeto.id),
    fk("Camada_userId_fkey", t.userId, user.id),
    fk("Camada_currentVersionId_fkey", t.currentVersionId, layerVersion.id, "set null"),
]);

export const layerVersion = pgTable("LayerVersion", {
    id: id(),
    camadaId: uuid("camadaId").notNull(),
    audio_url: text("audio_url").notNull(),
    nome_trilha: text("nome_trilha").notNull(),
    instrumento_tag: text("instrumento_tag").notNull(),
    delay_offset: integer("delay_offset").default(0).notNull(),
    volume_padrao: doublePrecision("volume_padrao").default(sql`1.0`).notNull(),
    bpm_original: integer("bpm_original"),
    transposicao_semitons: integer("transposicao_semitons").default(0).notNull(),
    versionNumber: integer("versionNumber").notNull(),
    mensagem: text("mensagem"),
    // Tag semântica opcional (ex: "v1.0-mix", "pré-master", "take-3")
    tag: text("tag"),
    createdAt: criadoEm(),
    autorId: uuid("autorId").notNull(),
}, (t): PgTableExtraConfigValue[] => [
    index("LayerVersion_camadaId_versionNumber_idx").on(t.camadaId, t.versionNumber),
    index("LayerVersion_camadaId_createdAt_idx").on(t.camadaId, t.createdAt),
    index("LayerVersion_autorId_idx").on(t.autorId),
    fk("LayerVersion_camadaId_fkey", t.camadaId, camada.id),
    fk("LayerVersion_autorId_fkey", t.autorId, user.id),
]);

export const layerBranch = pgTable("LayerBranch", {
    id: id(),
    nome: text("nome").notNull(),
    camadaId: uuid("camadaId").notNull(),
    baseVersionId: uuid("baseVersionId").notNull(),
    headVersionId: uuid("headVersionId").notNull(),
    isMain: boolean("isMain").default(false).notNull(),
    createdById: uuid("createdById").notNull(),
    createdAt: criadoEm(),
    updatedAt: atualizadoEm(),
}, (t) => [
    index("LayerBranch_camadaId_idx").on(t.camadaId),
    index("LayerBranch_createdById_idx").on(t.createdById),
    uniqueIndex("LayerBranch_camadaId_nome_key").on(t.camadaId, t.nome),
    fk("LayerBranch_camadaId_fkey", t.camadaId, camada.id),
    fk("LayerBranch_baseVersionId_fkey", t.baseVersionId, layerVersion.id, "restrict"),
    fk("LayerBranch_headVersionId_fkey", t.headVersionId, layerVersion.id, "restrict"),
    fk("LayerBranch_createdById_fkey", t.createdById, user.id),
]);

export const like = pgTable("Like", {
    id: id(),
    userId: uuid("userId").notNull(),
    projetoId: uuid("projetoId").notNull(),
    createdAt: criadoEm(),
}, (t) => [
    index("Like_userId_idx").on(t.userId),
    index("Like_projetoId_idx").on(t.projetoId),
    uniqueIndex("Like_userId_projetoId_key").on(t.userId, t.projetoId),
    fk("Like_userId_fkey", t.userId, user.id),
    fk("Like_projetoId_fkey", t.projetoId, projeto.id),
]);

export const notification = pgTable("Notification", {
    id: id(),
    tipo: notificationType("tipo").notNull(),
    mensagem: text("mensagem").notNull(),
    lida: boolean("lida").default(false).notNull(),
    userId: uuid("userId").notNull(),
    actorId: uuid("actorId"),
    projetoId: uuid("projetoId"),
    createdAt: criadoEm(),
}, (t) => [
    index("Notification_userId_createdAt_idx").on(t.userId, t.createdAt.desc().nullsFirst()),
    index("Notification_userId_lida_idx").on(t.userId, t.lida),
    index("Notification_tipo_idx").on(t.tipo),
    index("Notification_actorId_idx").on(t.actorId),
    fk("Notification_userId_fkey", t.userId, user.id),
    fk("Notification_actorId_fkey", t.actorId, user.id, "set null"),
]);

export const favorite = pgTable("Favorite", {
    id: id(),
    userId: uuid("userId").notNull(),
    projetoId: uuid("projetoId").notNull(),
    createdAt: criadoEm(),
}, (t) => [
    index("Favorite_userId_idx").on(t.userId),
    index("Favorite_projetoId_idx").on(t.projetoId),
    uniqueIndex("Favorite_userId_projetoId_key").on(t.userId, t.projetoId),
    fk("Favorite_userId_fkey", t.userId, user.id),
    fk("Favorite_projetoId_fkey", t.projetoId, projeto.id),
]);

// Comentário preso a um instante (em segundos) do áudio de uma camada.
export const comentario = pgTable("Comentario", {
    id: id(),
    camadaId: uuid("camadaId").notNull(),
    autorId: uuid("autorId").notNull(),
    segundos: doublePrecision("segundos").notNull(),
    texto: text("texto").notNull(),
    // Versão da camada que estava sendo ouvida quando o comentário foi feito.
    versaoNumero: integer("versaoNumero"),
    resolvido: boolean("resolvido").default(false).notNull(),
    createdAt: criadoEm(),
    updatedAt: atualizadoEm(),
}, (t) => [
    index("Comentario_camadaId_segundos_idx").on(t.camadaId, t.segundos),
    index("Comentario_autorId_idx").on(t.autorId),
    fk("Comentario_camadaId_fkey", t.camadaId, camada.id),
    fk("Comentario_autorId_fkey", t.autorId, user.id),
]);
