CREATE TYPE "public"."MusicGenre" AS ENUM('ROCK', 'POP', 'JAZZ', 'BLUES', 'FORRO', 'METAL', 'HIP_HOP', 'ELECTRONIC', 'CLASSICAL', 'LO_FI', 'INDIE', 'SERTANEJO', 'SAMBA', 'MPB', 'COUNTRY', 'FUNK', 'SOUNDTRACK', 'REGGAE');--> statement-breakpoint
CREATE TYPE "public"."NotificationType" AS ENUM('INVITE_RECEIVED', 'INVITE_ACCEPTED', 'NEW_LAYER', 'LAYER_APPROVED', 'PROJECT_REJECT', 'NEW_FOLLOWER', 'PROJECT_RELEASED', 'NEW_LIKE', 'NEW_COMMENT');--> statement-breakpoint
CREATE TYPE "public"."PapelColaborador" AS ENUM('PRODUTOR', 'MUSICO', 'OUVINTE');--> statement-breakpoint
CREATE TYPE "public"."StatusProjeto" AS ENUM('IDEIA', 'EM_GRAVACAO', 'EM_MIXAGEM', 'FINALIZADO');--> statement-breakpoint
CREATE TYPE "public"."SugestaoStatus" AS ENUM('ABERTA', 'EM_ANDAMENTO', 'RESOLVIDA');--> statement-breakpoint
CREATE TABLE "Camada" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome_trilha" text NOT NULL,
	"audio_url" text NOT NULL,
	"instrumento_tag" text NOT NULL,
	"delay_offset" integer DEFAULT 0 NOT NULL,
	"volume_padrao" double precision DEFAULT 1.0 NOT NULL,
	"esta_aprovada" boolean DEFAULT false NOT NULL,
	"duracao_ms" integer,
	"formato_audio" text DEFAULT 'mp3' NOT NULL,
	"bpm_original" integer,
	"transposicao_semitons" integer DEFAULT 0 NOT NULL,
	"projetoId" uuid NOT NULL,
	"userId" uuid NOT NULL,
	"deletedAt" timestamp (3),
	"currentVersionId" uuid,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Colaborador" (
	"id" uuid PRIMARY KEY NOT NULL,
	"userId" uuid NOT NULL,
	"projetoId" uuid NOT NULL,
	"cargo" text DEFAULT 'membro' NOT NULL,
	"papel" "PapelColaborador" DEFAULT 'MUSICO' NOT NULL,
	"joinedAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Comentario" (
	"id" uuid PRIMARY KEY NOT NULL,
	"camadaId" uuid NOT NULL,
	"autorId" uuid NOT NULL,
	"segundos" double precision NOT NULL,
	"texto" text NOT NULL,
	"versaoNumero" integer,
	"resolvido" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Convite" (
	"id" uuid PRIMARY KEY NOT NULL,
	"projetoId" uuid NOT NULL,
	"remetenteId" uuid NOT NULL,
	"email_destinatario" text NOT NULL,
	"cargo" text DEFAULT 'membro' NOT NULL,
	"papel" "PapelColaborador" DEFAULT 'MUSICO' NOT NULL,
	"mensagem" text,
	"token_convite" text NOT NULL,
	"expira_em" timestamp (3) NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ConviteLink" (
	"id" uuid PRIMARY KEY NOT NULL,
	"projetoId" uuid NOT NULL,
	"criadoPorId" uuid NOT NULL,
	"token" text NOT NULL,
	"cargo" text DEFAULT 'membro' NOT NULL,
	"papel" "PapelColaborador" DEFAULT 'MUSICO' NOT NULL,
	"max_usos" integer NOT NULL,
	"usos" integer DEFAULT 0 NOT NULL,
	"expira_em" timestamp (3) NOT NULL,
	"revogadoEm" timestamp (3),
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Favorite" (
	"id" uuid PRIMARY KEY NOT NULL,
	"userId" uuid NOT NULL,
	"projetoId" uuid NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Follows" (
	"followerId" uuid NOT NULL,
	"followingId" uuid NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "Follows_pkey" PRIMARY KEY("followerId","followingId")
);
--> statement-breakpoint
CREATE TABLE "LayerBranch" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"camadaId" uuid NOT NULL,
	"baseVersionId" uuid NOT NULL,
	"headVersionId" uuid NOT NULL,
	"isMain" boolean DEFAULT false NOT NULL,
	"createdById" uuid NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LayerVersion" (
	"id" uuid PRIMARY KEY NOT NULL,
	"camadaId" uuid NOT NULL,
	"audio_url" text NOT NULL,
	"nome_trilha" text NOT NULL,
	"instrumento_tag" text NOT NULL,
	"delay_offset" integer DEFAULT 0 NOT NULL,
	"volume_padrao" double precision DEFAULT 1.0 NOT NULL,
	"bpm_original" integer,
	"transposicao_semitons" integer DEFAULT 0 NOT NULL,
	"versionNumber" integer NOT NULL,
	"mensagem" text,
	"tag" text,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"autorId" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Like" (
	"id" uuid PRIMARY KEY NOT NULL,
	"userId" uuid NOT NULL,
	"projetoId" uuid NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "MuralPost" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conteudo" text NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"projetoId" uuid NOT NULL,
	"autorId" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Notification" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tipo" "NotificationType" NOT NULL,
	"mensagem" text NOT NULL,
	"lida" boolean DEFAULT false NOT NULL,
	"userId" uuid NOT NULL,
	"actorId" uuid,
	"projetoId" uuid,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Projeto" (
	"id" uuid PRIMARY KEY NOT NULL,
	"titulo" text NOT NULL,
	"genero" "MusicGenre" NOT NULL,
	"bpm" integer DEFAULT 120 NOT NULL,
	"escala" text,
	"descricao" text,
	"audio_guia" text NOT NULL,
	"audio_metadata" jsonb,
	"status" "StatusProjeto" DEFAULT 'IDEIA' NOT NULL,
	"userId" uuid NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"deletedAt" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "RefreshToken" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"userId" uuid NOT NULL,
	"expiresAt" timestamp (3) NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"usedAt" timestamp (3),
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Sugestao" (
	"id" uuid PRIMARY KEY NOT NULL,
	"titulo" text NOT NULL,
	"descricao" text NOT NULL,
	"status" "SugestaoStatus" DEFAULT 'ABERTA' NOT NULL,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"projetoId" uuid NOT NULL,
	"autorId" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "User" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nome_completo" text NOT NULL,
	"email" text NOT NULL,
	"senha" text NOT NULL,
	"cpf" text NOT NULL,
	"cpf_hash" text,
	"bio" text,
	"instrumentos" text[],
	"avatar_url" text,
	"createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp (3) NOT NULL,
	"deletedAt" timestamp (3)
);
--> statement-breakpoint
ALTER TABLE "Camada" ADD CONSTRAINT "Camada_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Camada" ADD CONSTRAINT "Camada_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Camada" ADD CONSTRAINT "Camada_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "public"."LayerVersion"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Comentario" ADD CONSTRAINT "Comentario_camadaId_fkey" FOREIGN KEY ("camadaId") REFERENCES "public"."Camada"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Comentario" ADD CONSTRAINT "Comentario_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Convite" ADD CONSTRAINT "Convite_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Convite" ADD CONSTRAINT "Convite_remetenteId_fkey" FOREIGN KEY ("remetenteId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ConviteLink" ADD CONSTRAINT "ConviteLink_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ConviteLink" ADD CONSTRAINT "ConviteLink_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Follows" ADD CONSTRAINT "Follows_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Follows" ADD CONSTRAINT "Follows_followingId_fkey" FOREIGN KEY ("followingId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_camadaId_fkey" FOREIGN KEY ("camadaId") REFERENCES "public"."Camada"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_baseVersionId_fkey" FOREIGN KEY ("baseVersionId") REFERENCES "public"."LayerVersion"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_headVersionId_fkey" FOREIGN KEY ("headVersionId") REFERENCES "public"."LayerVersion"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LayerBranch" ADD CONSTRAINT "LayerBranch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LayerVersion" ADD CONSTRAINT "LayerVersion_camadaId_fkey" FOREIGN KEY ("camadaId") REFERENCES "public"."Camada"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LayerVersion" ADD CONSTRAINT "LayerVersion_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Like" ADD CONSTRAINT "Like_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Like" ADD CONSTRAINT "Like_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MuralPost" ADD CONSTRAINT "MuralPost_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "MuralPost" ADD CONSTRAINT "MuralPost_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Projeto" ADD CONSTRAINT "Projeto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Sugestao" ADD CONSTRAINT "Sugestao_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "public"."Projeto"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Sugestao" ADD CONSTRAINT "Sugestao_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "Camada_currentVersionId_key" ON "Camada" USING btree ("currentVersionId");--> statement-breakpoint
CREATE INDEX "Camada_projetoId_instrumento_tag_esta_aprovada_idx" ON "Camada" USING btree ("projetoId","instrumento_tag","esta_aprovada");--> statement-breakpoint
CREATE INDEX "Camada_projetoId_esta_aprovada_idx" ON "Camada" USING btree ("projetoId","esta_aprovada");--> statement-breakpoint
CREATE INDEX "Camada_userId_idx" ON "Camada" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "Camada_createdAt_idx" ON "Camada" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "Colaborador_projetoId_idx" ON "Colaborador" USING btree ("projetoId");--> statement-breakpoint
CREATE INDEX "Colaborador_userId_idx" ON "Colaborador" USING btree ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "Colaborador_userId_projetoId_key" ON "Colaborador" USING btree ("userId","projetoId");--> statement-breakpoint
CREATE INDEX "Comentario_camadaId_segundos_idx" ON "Comentario" USING btree ("camadaId","segundos");--> statement-breakpoint
CREATE INDEX "Comentario_autorId_idx" ON "Comentario" USING btree ("autorId");--> statement-breakpoint
CREATE UNIQUE INDEX "Convite_token_convite_key" ON "Convite" USING btree ("token_convite");--> statement-breakpoint
CREATE INDEX "Convite_projetoId_idx" ON "Convite" USING btree ("projetoId");--> statement-breakpoint
CREATE INDEX "Convite_remetenteId_idx" ON "Convite" USING btree ("remetenteId");--> statement-breakpoint
CREATE INDEX "Convite_email_destinatario_idx" ON "Convite" USING btree ("email_destinatario");--> statement-breakpoint
CREATE UNIQUE INDEX "ConviteLink_token_key" ON "ConviteLink" USING btree ("token");--> statement-breakpoint
CREATE INDEX "ConviteLink_projetoId_idx" ON "ConviteLink" USING btree ("projetoId");--> statement-breakpoint
CREATE INDEX "ConviteLink_criadoPorId_idx" ON "ConviteLink" USING btree ("criadoPorId");--> statement-breakpoint
CREATE INDEX "Favorite_userId_idx" ON "Favorite" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "Favorite_projetoId_idx" ON "Favorite" USING btree ("projetoId");--> statement-breakpoint
CREATE UNIQUE INDEX "Favorite_userId_projetoId_key" ON "Favorite" USING btree ("userId","projetoId");--> statement-breakpoint
CREATE INDEX "Follows_followerId_idx" ON "Follows" USING btree ("followerId");--> statement-breakpoint
CREATE INDEX "Follows_followingId_idx" ON "Follows" USING btree ("followingId");--> statement-breakpoint
CREATE INDEX "LayerBranch_camadaId_idx" ON "LayerBranch" USING btree ("camadaId");--> statement-breakpoint
CREATE INDEX "LayerBranch_createdById_idx" ON "LayerBranch" USING btree ("createdById");--> statement-breakpoint
CREATE UNIQUE INDEX "LayerBranch_camadaId_nome_key" ON "LayerBranch" USING btree ("camadaId","nome");--> statement-breakpoint
CREATE INDEX "LayerVersion_camadaId_versionNumber_idx" ON "LayerVersion" USING btree ("camadaId","versionNumber");--> statement-breakpoint
CREATE INDEX "LayerVersion_camadaId_createdAt_idx" ON "LayerVersion" USING btree ("camadaId","createdAt");--> statement-breakpoint
CREATE INDEX "LayerVersion_autorId_idx" ON "LayerVersion" USING btree ("autorId");--> statement-breakpoint
CREATE INDEX "Like_userId_idx" ON "Like" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "Like_projetoId_idx" ON "Like" USING btree ("projetoId");--> statement-breakpoint
CREATE UNIQUE INDEX "Like_userId_projetoId_key" ON "Like" USING btree ("userId","projetoId");--> statement-breakpoint
CREATE INDEX "MuralPost_projetoId_idx" ON "MuralPost" USING btree ("projetoId");--> statement-breakpoint
CREATE INDEX "MuralPost_autorId_idx" ON "MuralPost" USING btree ("autorId");--> statement-breakpoint
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification" USING btree ("userId","createdAt" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "Notification_userId_lida_idx" ON "Notification" USING btree ("userId","lida");--> statement-breakpoint
CREATE INDEX "Notification_tipo_idx" ON "Notification" USING btree ("tipo");--> statement-breakpoint
CREATE INDEX "Notification_actorId_idx" ON "Notification" USING btree ("actorId");--> statement-breakpoint
CREATE INDEX "Projeto_userId_createdAt_idx" ON "Projeto" USING btree ("userId","createdAt" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "Projeto_createdAt_genero_idx" ON "Projeto" USING btree ("createdAt","genero");--> statement-breakpoint
CREATE INDEX "Projeto_genero_idx" ON "Projeto" USING btree ("genero");--> statement-breakpoint
CREATE INDEX "Projeto_userId_deletedAt_idx" ON "Projeto" USING btree ("userId","deletedAt");--> statement-breakpoint
CREATE INDEX "Projeto_deletedAt_createdAt_id_idx" ON "Projeto" USING btree ("deletedAt","createdAt" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "Projeto_deletedAt_genero_createdAt_id_idx" ON "Projeto" USING btree ("deletedAt","genero","createdAt" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "RefreshToken_token_key" ON "RefreshToken" USING btree ("token");--> statement-breakpoint
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "RefreshToken_token_idx" ON "RefreshToken" USING btree ("token");--> statement-breakpoint
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken" USING btree ("expiresAt");--> statement-breakpoint
CREATE INDEX "Sugestao_projetoId_idx" ON "Sugestao" USING btree ("projetoId");--> statement-breakpoint
CREATE INDEX "Sugestao_autorId_idx" ON "Sugestao" USING btree ("autorId");--> statement-breakpoint
CREATE INDEX "Sugestao_status_idx" ON "Sugestao" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "User_email_key" ON "User" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "User_cpf_hash_key" ON "User" USING btree ("cpf_hash");