-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SugestaoStatus" AS ENUM ('ABERTA', 'EM_ANDAMENTO', 'RESOLVIDA');

-- CreateEnum
CREATE TYPE "StatusProjeto" AS ENUM ('IDEIA', 'EM_GRAVACAO', 'EM_MIXAGEM', 'FINALIZADO');

-- CreateEnum
CREATE TYPE "PapelColaborador" AS ENUM ('PRODUTOR', 'MUSICO', 'OUVINTE');

-- CreateEnum
CREATE TYPE "MusicGenre" AS ENUM ('ROCK', 'POP', 'JAZZ', 'BLUES', 'FORRO', 'METAL', 'HIP_HOP', 'ELECTRONIC', 'CLASSICAL', 'LO_FI', 'INDIE', 'SERTANEJO', 'SAMBA', 'MPB', 'COUNTRY', 'FUNK', 'SOUNDTRACK', 'REGGAE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('INVITE_RECEIVED', 'INVITE_ACCEPTED', 'NEW_LAYER', 'LAYER_APPROVED', 'PROJECT_REJECT', 'NEW_FOLLOWER', 'PROJECT_RELEASED', 'NEW_LIKE', 'NEW_COMMENT');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "nome_completo" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senha" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "cpf_hash" TEXT,
    "bio" TEXT,
    "instrumentos" TEXT[],
    "avatar_url" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Follows" (
    "followerId" UUID NOT NULL,
    "followingId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Follows_pkey" PRIMARY KEY ("followerId","followingId")
);

-- CreateTable
CREATE TABLE "Projeto" (
    "id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "genero" "MusicGenre" NOT NULL,
    "bpm" INTEGER NOT NULL DEFAULT 120,
    "escala" TEXT,
    "descricao" TEXT,
    "audio_guia" TEXT NOT NULL,
    "audio_metadata" JSONB,
    "status" "StatusProjeto" NOT NULL DEFAULT 'IDEIA',
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Projeto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sugestao" (
    "id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "status" "SugestaoStatus" NOT NULL DEFAULT 'ABERTA',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projetoId" UUID NOT NULL,
    "autorId" UUID NOT NULL,

    CONSTRAINT "Sugestao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MuralPost" (
    "id" UUID NOT NULL,
    "conteudo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projetoId" UUID NOT NULL,
    "autorId" UUID NOT NULL,

    CONSTRAINT "MuralPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Convite" (
    "id" UUID NOT NULL,
    "projetoId" UUID NOT NULL,
    "remetenteId" UUID NOT NULL,
    "email_destinatario" TEXT NOT NULL,
    "cargo" TEXT NOT NULL DEFAULT 'membro',
    "papel" "PapelColaborador" NOT NULL DEFAULT 'MUSICO',
    "mensagem" TEXT,
    "token_convite" TEXT NOT NULL,
    "expira_em" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Convite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConviteLink" (
    "id" UUID NOT NULL,
    "projetoId" UUID NOT NULL,
    "criadoPorId" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "cargo" TEXT NOT NULL DEFAULT 'membro',
    "papel" "PapelColaborador" NOT NULL DEFAULT 'MUSICO',
    "max_usos" INTEGER NOT NULL,
    "usos" INTEGER NOT NULL DEFAULT 0,
    "expira_em" TIMESTAMP(3) NOT NULL,
    "revogadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConviteLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Colaborador" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "projetoId" UUID NOT NULL,
    "cargo" TEXT NOT NULL DEFAULT 'membro',
    "papel" "PapelColaborador" NOT NULL DEFAULT 'MUSICO',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Colaborador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Camada" (
    "id" UUID NOT NULL,
    "nome_trilha" TEXT NOT NULL,
    "audio_url" TEXT NOT NULL,
    "instrumento_tag" TEXT NOT NULL,
    "delay_offset" INTEGER NOT NULL DEFAULT 0,
    "volume_padrao" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "esta_aprovada" BOOLEAN NOT NULL DEFAULT false,
    "duracao_ms" INTEGER,
    "formato_audio" TEXT NOT NULL DEFAULT 'mp3',
    "bpm_original" INTEGER,
    "transposicao_semitons" INTEGER NOT NULL DEFAULT 0,
    "projetoId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "currentVersionId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Camada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LayerVersion" (
    "id" UUID NOT NULL,
    "camadaId" UUID NOT NULL,
    "audio_url" TEXT NOT NULL,
    "nome_trilha" TEXT NOT NULL,
    "instrumento_tag" TEXT NOT NULL,
    "delay_offset" INTEGER NOT NULL DEFAULT 0,
    "volume_padrao" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "bpm_original" INTEGER,
    "transposicao_semitons" INTEGER NOT NULL DEFAULT 0,
    "versionNumber" INTEGER NOT NULL,
    "mensagem" TEXT,
    "tag" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "autorId" UUID NOT NULL,

    CONSTRAINT "LayerVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LayerBranch" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "camadaId" UUID NOT NULL,
    "baseVersionId" UUID NOT NULL,
    "headVersionId" UUID NOT NULL,
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LayerBranch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Like" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "projetoId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Like_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "tipo" "NotificationType" NOT NULL,
    "mensagem" TEXT NOT NULL,
    "lida" BOOLEAN NOT NULL DEFAULT false,
    "userId" UUID NOT NULL,
    "actorId" UUID,
    "projetoId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Favorite" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "projetoId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Favorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comentario" (
    "id" UUID NOT NULL,
    "camadaId" UUID NOT NULL,
    "autorId" UUID NOT NULL,
    "segundos" DOUBLE PRECISION NOT NULL,
    "texto" TEXT NOT NULL,
    "versaoNumero" INTEGER,
    "resolvido" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Comentario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_cpf_hash_key" ON "User"("cpf_hash");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_token_key" ON "RefreshToken"("token");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "RefreshToken_token_idx" ON "RefreshToken"("token");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE INDEX "Follows_followerId_idx" ON "Follows"("followerId");

-- CreateIndex
CREATE INDEX "Follows_followingId_idx" ON "Follows"("followingId");

-- CreateIndex
CREATE INDEX "Projeto_userId_createdAt_idx" ON "Projeto"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Projeto_createdAt_genero_idx" ON "Projeto"("createdAt", "genero");

-- CreateIndex
CREATE INDEX "Projeto_genero_idx" ON "Projeto"("genero");

-- CreateIndex
CREATE INDEX "Projeto_userId_deletedAt_idx" ON "Projeto"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "Projeto_deletedAt_createdAt_id_idx" ON "Projeto"("deletedAt", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Projeto_deletedAt_genero_createdAt_id_idx" ON "Projeto"("deletedAt", "genero", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Sugestao_projetoId_idx" ON "Sugestao"("projetoId");

-- CreateIndex
CREATE INDEX "Sugestao_autorId_idx" ON "Sugestao"("autorId");

-- CreateIndex
CREATE INDEX "Sugestao_status_idx" ON "Sugestao"("status");

-- CreateIndex
CREATE INDEX "MuralPost_projetoId_idx" ON "MuralPost"("projetoId");

-- CreateIndex
CREATE INDEX "MuralPost_autorId_idx" ON "MuralPost"("autorId");

-- CreateIndex
CREATE UNIQUE INDEX "Convite_token_convite_key" ON "Convite"("token_convite");

-- CreateIndex
CREATE INDEX "Convite_projetoId_idx" ON "Convite"("projetoId");

-- CreateIndex
CREATE INDEX "Convite_remetenteId_idx" ON "Convite"("remetenteId");

-- CreateIndex
CREATE INDEX "Convite_email_destinatario_idx" ON "Convite"("email_destinatario");

-- CreateIndex
CREATE UNIQUE INDEX "ConviteLink_token_key" ON "ConviteLink"("token");

-- CreateIndex
CREATE INDEX "ConviteLink_projetoId_idx" ON "ConviteLink"("projetoId");

-- CreateIndex
CREATE INDEX "ConviteLink_criadoPorId_idx" ON "ConviteLink"("criadoPorId");

-- CreateIndex
CREATE INDEX "Colaborador_projetoId_idx" ON "Colaborador"("projetoId");

-- CreateIndex
CREATE INDEX "Colaborador_userId_idx" ON "Colaborador"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Colaborador_userId_projetoId_key" ON "Colaborador"("userId", "projetoId");

-- CreateIndex
CREATE UNIQUE INDEX "Camada_currentVersionId_key" ON "Camada"("currentVersionId");

-- CreateIndex
CREATE INDEX "Camada_projetoId_instrumento_tag_esta_aprovada_idx" ON "Camada"("projetoId", "instrumento_tag", "esta_aprovada");

-- CreateIndex
CREATE INDEX "Camada_projetoId_esta_aprovada_idx" ON "Camada"("projetoId", "esta_aprovada");

-- CreateIndex
CREATE INDEX "Camada_userId_idx" ON "Camada"("userId");

-- CreateIndex
CREATE INDEX "Camada_createdAt_idx" ON "Camada"("createdAt");

-- CreateIndex
CREATE INDEX "LayerVersion_camadaId_versionNumber_idx" ON "LayerVersion"("camadaId", "versionNumber");

-- CreateIndex
CREATE INDEX "LayerVersion_camadaId_createdAt_idx" ON "LayerVersion"("camadaId", "createdAt");

-- CreateIndex
CREATE INDEX "LayerVersion_autorId_idx" ON "LayerVersion"("autorId");

-- CreateIndex
CREATE INDEX "LayerBranch_camadaId_idx" ON "LayerBranch"("camadaId");

-- CreateIndex
CREATE INDEX "LayerBranch_createdById_idx" ON "LayerBranch"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "LayerBranch_camadaId_nome_key" ON "LayerBranch"("camadaId", "nome");

-- CreateIndex
CREATE INDEX "Like_userId_idx" ON "Like"("userId");

-- CreateIndex
CREATE INDEX "Like_projetoId_idx" ON "Like"("projetoId");

-- CreateIndex
CREATE UNIQUE INDEX "Like_userId_projetoId_key" ON "Like"("userId", "projetoId");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Notification_userId_lida_idx" ON "Notification"("userId", "lida");

-- CreateIndex
CREATE INDEX "Notification_tipo_idx" ON "Notification"("tipo");

-- CreateIndex
CREATE INDEX "Notification_actorId_idx" ON "Notification"("actorId");

-- CreateIndex
CREATE INDEX "Favorite_userId_idx" ON "Favorite"("userId");

-- CreateIndex
CREATE INDEX "Favorite_projetoId_idx" ON "Favorite"("projetoId");

-- CreateIndex
CREATE UNIQUE INDEX "Favorite_userId_projetoId_key" ON "Favorite"("userId", "projetoId");

-- CreateIndex
CREATE INDEX "Comentario_camadaId_segundos_idx" ON "Comentario"("camadaId", "segundos");

-- CreateIndex
CREATE INDEX "Comentario_autorId_idx" ON "Comentario"("autorId");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follows" ADD CONSTRAINT "Follows_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follows" ADD CONSTRAINT "Follows_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Projeto" ADD CONSTRAINT "Projeto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sugestao" ADD CONSTRAINT "Sugestao_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sugestao" ADD CONSTRAINT "Sugestao_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MuralPost" ADD CONSTRAINT "MuralPost_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MuralPost" ADD CONSTRAINT "MuralPost_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Convite" ADD CONSTRAINT "Convite_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Convite" ADD CONSTRAINT "Convite_remetenteId_fkey" FOREIGN KEY ("remetenteId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConviteLink" ADD CONSTRAINT "ConviteLink_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConviteLink" ADD CONSTRAINT "ConviteLink_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Camada" ADD CONSTRAINT "Camada_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Camada" ADD CONSTRAINT "Camada_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Camada" ADD CONSTRAINT "Camada_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "LayerVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayerVersion" ADD CONSTRAINT "LayerVersion_camadaId_fkey" FOREIGN KEY ("camadaId") REFERENCES "Camada"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayerVersion" ADD CONSTRAINT "LayerVersion_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_camadaId_fkey" FOREIGN KEY ("camadaId") REFERENCES "Camada"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_baseVersionId_fkey" FOREIGN KEY ("baseVersionId") REFERENCES "LayerVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_headVersionId_fkey" FOREIGN KEY ("headVersionId") REFERENCES "LayerVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Like" ADD CONSTRAINT "Like_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Like" ADD CONSTRAINT "Like_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comentario" ADD CONSTRAINT "Comentario_camadaId_fkey" FOREIGN KEY ("camadaId") REFERENCES "Camada"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comentario" ADD CONSTRAINT "Comentario_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

