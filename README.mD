# AMOTIF

Plataforma de desenvolvimento musical colaborativo e assincrono. Inspirada em conceitos de versionamento distribuido, funciona como um "Git para musicos".

---

## Visao Geral

O AMOTIF nasce da lacuna existente entre ferramentas de DAW locais e plataformas genericas de compartilhamento de arquivos. A plataforma oferece um ambiente nativo para o fluxo de trabalho colaborativo da musica moderna, permitindo que musicos, produtores e compositores criem projetos, registrem versoes de faixas e stems, colaborem de forma assincrona e sincronizem camadas de audio com controle preciso de offset temporal.

O funcionamento baseia-se na ideia de projetos musicais compartilhados. Cada projeto representa uma composicao em desenvolvimento e contem informacoes tecnicas fundamentais como andamento (BPM), tonalidade, descricao artistica e uma faixa guia inicial. A partir desse ponto, outros musicos podem adicionar novas camadas instrumentais -- vocais, guitarra, bateria, sintetizadores.

Cada contribuicao e registrada como uma camada independente (layer), mantendo rastreabilidade completa de autoria, tempo de entrada na musica e alinhamento com a faixa original. O modelo garante que a obra evolua sem sobrescrever contribuicoes anteriores, preservando o historico criativo.

O sistema adota um mecanismo de aprovacao controlado pelo criador do projeto, que decide quais contribuicoes passam a integrar oficialmente a composicao. Equilibra-se colaboracao aberta com direcao artistica centralizada.

O objetivo principal e remover barreiras geograficas e logisticas da producao musical colaborativa, permitindo que artistas de diferentes locais contribuam para uma mesma obra de forma organizada, tecnica e segura.

---

## Funcionalidades

### Gestao de Projetos Musicais
- Criacao de projetos com parametros tecnicos: BPM (20-300), tonalidade, genero musical, audio guia
- Edicao de metadados e exclusao pelo autor
- Feed de projetos publicos com filtros por genero e faixa de BPM
- Sistema de favoritos

### Camadas de Audio (Layers)
- Envio de camadas instrumentais com URL do arquivo no cloud storage
- Offset de sincronizacao em milissegundos para alinhamento temporal entre camadas
- Override opcional de BPM por layer
- Fluxo de aprovacao: pending, approved, rejected
- Controle total do autor sobre quais contribuicoes se tornam oficiais

### Colaboracao
- Sistema de convites por email para projetos especificos
- Accept/reject de convites com notificacao automatica
- Gestao de colaboradores ativos por projeto
- Remocao de colaboradores pelo autor

### Interacao Social
- Perfil de usuario com biografia, instrumentos e estatisticas
- Sistema de seguidores (follow/unfollow)
- Notificacoes em tempo real para eventos relevantes
- Mural de comunicacao por projeto

### Busca e Exploracao
- Busca por usuarios filtrando por instrumento
- Busca por projetos com filtros combinaveis (query, genero, BPM min/max)

### Estudio Virtual
- Mixer com controles de volume, pan e mute por camada
- Visualizacao de formas de onda
- Controles de play/pause globais e individuais

---

## Fluxo de Colaboracao (Exemplo Pratico)

1. **Joao** cria o projeto "Samba de Verao", define BPM 110 e sobe um audio de violao.
2. **Maria** ve o projeto, baixa o audio do violao, grava uma flauta em sua casa e faz o upload da Camada.
3. **Joao** recebe uma notificacao, da o "play" e ouve o violao dele + a flauta da Maria sincronizados.
4. **Joao** clica em "Aprovar" e agora o projeto "Samba de Verao" tem dois instrumentos oficiais.

---

## Arquitetura

A aplicacao adota uma arquitetura flat baseada em plugins Fastify, com separacao clara de responsabilidades.

### API Principal (Fastify + Bun)

Backend responsavel por toda a logica de negocio: autenticacao JWT, autorizacao via hooks, gestao de entidades (projetos, layers, colaboradores, follows, notificacoes), buscas, integracao com o banco de dados e upload de arquivos de audio.

A arquitetura interna segue o modelo de plugins do Fastify, onde cada dominio e encapsulado como um plugin autonomo com suas rotas e schemas associados. A validacao de requisicoes e feita via schemas TypeBox com compilacao JIT, garantindo type-safety em runtime e eliminando codigo boilerplate.

### Fluxo de Upload

O trafego de audio segue um caminho otimizado:

1. **Upload:** O frontend envia o binario via `multipart/form-data` para o endpoint `POST /upload`.
2. **Streaming:** A API valida o tamanho (maximo 50MB) e a assinatura do arquivo, e transmite via streaming para o Supabase Storage.
3. **Persistencia:** Apos o sucesso, a URL final e vinculada a Layer no banco de dados via Drizzle.

Detalhes: [documents/Architecture.md](./documents/Architecture.md)

### Manutencao (`POST /api/cleanup`)

Remove convites expirados e notificacoes lidas com mais de 7 dias. A rota nao usa JWT de usuario: e destinada a um cron e exige o header `x-cleanup-secret` igual a variavel de ambiente `CLEANUP_SECRET`. Sem `CLEANUP_SECRET` definido, a rota responde `503` (desativada).

```bash
curl -X POST -H "x-cleanup-secret: $CLEANUP_SECRET" https://<host>/api/cleanup
```

---

## Stack Tecnologica

| Componente         | Tecnologia                       | Funcao                                                           |
|--------------------|----------------------------------|------------------------------------------------------------------|
| Backend API        | Fastify v5 + Bun                 | API REST com validacao JIT, plugins encapsulados e upload        |
| Banco de Dados     | PostgreSQL (Neon)                | Persistencia relacional com branching serverless                 |
| ORM                | Drizzle ORM                      | Consultas SQL tipadas com migrations versionadas                 |
| Validacao          | TypeBox                          | Schemas executaveis com geracao automatica de tipos              |
| Frontend           | React 19 + Vite + TypeScript     | Interface com React Compiler e CSS modular                       |
| Armazenamento      | Supabase Storage                 | Entrega global de arquivos binarios                              |
| Deploy             | Render                           | PaaS com deploys automaticos via Git                             |

### Por que cada tecnologia?

- **Fastify:** Framework mais rapido do ecossistema Node.js (~45k req/s vs ~15k do Express). Validacao nativa de schemas com performance minima.
- **Bun:** Startup em ~50ms (vs ~200ms do Node.js), throughput HTTP de ~50k req/s, consumo base de ~30MB de memoria. Compativel com todo o ecossistema Node.js.
- **Drizzle:** Consultas tipadas e proximas do SQL, sem engine nem etapa de geracao de cliente. Usa o `Bun.sql`, cliente PostgreSQL nativo do Bun, entao funciona com qualquer PostgreSQL. O pacote `pg` e so de desenvolvimento, para o `db:studio`.
- **TypeBox:** Garante que o usuario nao envie um "texto" onde deveria ser um "CPF". Type-safety em runtime com schemas reutilizaveis.
- **Supabase Storage:** O banco de dados (Neon) guarda o link, o Supabase guarda o arquivo fisico. Melhor forma de manter custo zero.

---

## Modelo de Dados

### Usuario (A Identidade)
Identidade do musico com validacao de CPF. Cada campo tem funcao tecnica ou social:
- **Nome Completo:** Para creditos autorais (essencial em musica).
- **Email:** Login e notificacoes.
- **Senha:** Protecao da conta (armazenada via Hash/Argon2id).
- **CPF:** Seguranca e validacao de usuario real. Util para futura implementacao de protecao de direitos autorais.
- **Bio/Instrumentos:** Permite que outros musicos encontrem e convidem o usuario para projetos.

### Projeto (A Musica)
Composicao em desenvolvimento com parametros tecnicos:
- **Titulo:** Nome da obra.
- **BPM (Batidas por Minuto):** O "relogio" da musica. Sem isso, o colaborador nao sabe em que velocidade gravar.
- **Escala/Tom:** Diz ao musico quais notas ele pode tocar.
- **Audio Guia:** A primeira track que serve de base para todos os outros.
- **Genero:** Enum (ROCK, POP, JAZZ, CLASSICAL, ELECTRONIC, MPB, OTHER).

### Layer (A Contribuicao)
Camada independente de audio:
- **Arquivo de Audio (URL):** Link para o arquivo .mp3 ou .wav no Supabase Storage.
- **Tipo de Instrumento:** Tag para filtrar (ex: "Percussao", "Sintetizador").
- **Delay/Offset (Tecnico):** Ajuste em milissegundos para garantir alinhamento perfeito com a base.
- **Status:** pending, approved, rejected.

### Entidades Auxiliares
- **Convite:** Token unico para convite de colaboracao, com expiracao de 7 dias.
- **Colaboracao:** Relacionamento many-to-many entre usuarios e projetos.
- **Follow:** Relacionamento de seguidor/seguido.
- **Notificacao:** Registro de eventos: convite recebido, layer aprovada, novo seguidor, like, etc.
- **Favorito:** Projetos salvos pelo usuario.

---

## Decisoes Tecnicas

### Fastify-native vs MVC Tradicional

A aplicacao nao utiliza o padrao MVC com camadas de Controllers, Services e Repositories. A estrutura e flat: cada rota e um plugin Fastify que acessa o banco diretamente (`Fastify.db`). Hooks reutilizaveis cuidam de autenticacao e autorizacao.

Em uma estrutura MVC tradicional, a requisicao percorre Controller -> Service -> Repository -> ORM. No AMOTIF: Rota -> Drizzle.

Detalhes: [documents/organization.md](./documents/organization.md)

### Type-Safety End-to-End

A combinacao Bun + Fastify + TypeBox proporciona type-safety em todas as camadas:
- Types compartilhados entre backend e frontend
- Validacao em boundaries: cada requisicao e validada antes de tocar logica de negocio
- Consistencia de dados: o mesmo schema usado para validacao e usado para serializacao de resposta

| Abordagem                  | Linhas de codigo (validar 5 campos) |
|----------------------------|--------------------------------------|
| Manual (if/else)           | ~30 linhas                           |
| Yup/Joi                    | ~15 linhas                           |
| TypeBox + Fastify          | ~5 linhas                            |

Detalhes: [documents/typebox-fastify-bun.md](./documents/typebox-fastify-bun.md)

---

## Estrutura do Projeto

```
AMOTIF/
├── backend/
│   ├── src/
│   │   ├── server.ts              # Entrypoint do servidor
│   │   ├── hooks/                 # Middlewares (JWT, verificacao de dono)
│   │   ├── db/                    # Schema do Drizzle e consultas reutilizadas
│   │   ├── lib/                   # Conexao com o banco, sessao, senha, error handler global
│   │   ├── routers/               # Rotas por dominio
│   │   │   ├── user/              # Cadastro, login, perfil, instrumentos
│   │   │   ├── projetos/          # CRUD, feed, mural, favoritos
│   │   │   ├── layers/            # Criar, editar, autorizar, deletar
│   │   │   ├── colaboration/      # Convites, accept/reject, gestao
│   │   │   ├── follows/           # Follow/unfollow, listagem
│   │   │   ├── likes/             # Curtir projetos
│   │   │   ├── notification/      # Listagem e mark-all-read
│   │   │   ├── search/            # Busca por usuarios e projetos
│   │   │   └── health/            # Health check e benchmark
│   │   └── schemas/               # Definicoes TypeBox por dominio
│   ├── drizzle/                   # Migrations versionadas (SQL)
│   ├── scripts/                   # Baseline do banco e manutencao de CPFs
│   └── tests/                     # Testes de integracao (Bun test)
├── frontend/
│   ├── src/
│   │   ├── pages/                 # Paginas da aplicacao
│   │   ├── components/            # Componentes React
│   │   ├── styles/                # CSS modular por pagina
│   │   ├── schemas/               # Validacao Zod no frontend
│   │   └── utility/               # Helpers e utilitarios
│   └── public/                    # Assets estaticos
└── documents/                     # Documentacao tecnica
```

---

## Configuracao e Execucao

Requisitos: [Bun](https://bun.sh). Instale as dependencias com `bun run itl` na raiz.

### Variaveis de ambiente (`backend/.env`)

| Variavel | Obrigatoria | Uso |
|----------|-------------|-----|
| `DATABASE_URL` | sim | Conexao PostgreSQL (Neon) |
| `JWT_PASSWORD` | sim | Assinatura do JWT. Nao e usada para mais nada |
| `COOKIE_SECRET` | sim | Assinatura dos cookies. Deve ser diferente do JWT |
| `CPF_ENCRYPTION_KEY` | sim | Chave AES-256-GCM do CPF. **Perdida, os CPFs nao podem mais ser lidos** |
| `CPF_INDEX_SECRET` | sim | Chave do HMAC usado na busca por CPF (`cpf_hash`) |
| `CPF_ENCRYPTION_SALT` | nao | Salt da derivacao da chave do CPF |
| `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_BUCKET` | sim | Storage de audio |
| `STATE_APP` | nao | `DEV` desativa cookies `secure`, rate limit e proxy confiavel |
| `CLEANUP_SECRET` | nao | Habilita `POST /api/cleanup` |
| `CORS_ORIGINS` | nao | Origens extras do frontend, separadas por virgula. `http://localhost:5173` so e aceito fora de producao |
| `TRUST_PROXY` | nao | Proxy confiavel para descobrir o IP do cliente: `true`, `false` ou o numero de proxies. Padrao: `true` em producao |

O servidor nao sobe se `JWT_PASSWORD`, `COOKIE_SECRET`, `CPF_ENCRYPTION_KEY` ou `CPF_INDEX_SECRET` estiverem ausentes.

### Comandos

```bash
cd backend  && bun run dev      # API em http://localhost:3333
cd frontend && bun run dev      # App em http://localhost:5173
cd backend  && bun run teste    # Testes do backend (Postgres em memoria, PGlite)
cd backend  && bun run check    # Checagem de tipos
cd frontend && bun run test     # Testes do frontend
```

### Banco de dados

O modelo fica em `backend/src/db/schema.ts` e as migrations em `backend/drizzle/`.

```bash
cd backend
bun run db:generate    # Gera uma migration a partir das mudancas no schema.ts
bun run db:migrate     # Aplica as migrations pendentes no banco de DATABASE_URL
bun run db:studio      # Abre o Drizzle Studio
```

Um banco vazio precisa apenas de `bun run db:migrate`. Um banco criado na epoca do Prisma ja tem as tabelas, entao a primeira migration deve ser registrada sem ser executada. Faca um backup e rode uma unica vez, com os comandos nesta ordem:

```bash
bun run db:baseline              # So compara o banco com o schema esperado, nao grava nada
bun run db:baseline --aplicar    # Registra a migration 0000 como ja aplicada
bun run db:migrate               # Aplica as seguintes (a 0001 troca refresh tokens por hashes)
bun run cpf:reencrypt:dry        # Mostra CPFs antigos a normalizar e contas duplicadas, sem gravar
bun run cpf:reencrypt            # Grava a normalizacao
```

Se o `db:baseline` acusar algo que impede a troca, o banco esta atrasado: aplique as migrations do Prisma que faltam a partir da branch `main` (`bunx prisma migrate deploy`) e repita. Os comandos de CPF precisam das mesmas chaves (`CPF_ENCRYPTION_KEY`, `CPF_INDEX_SECRET`) do servidor de producao. Contas duplicadas sao apenas listadas.

A 0001 deve ser aplicada junto com o deploy do codigo que usa Drizzle: a versao antiga nao reconhece os tokens em hash.

### Sessao

O access token dura 4 horas e o refresh token 7 dias. O refresh token e rotacionado a cada uso, entao a sessao se estende enquanto o usuario voltar ao menos uma vez a cada 7 dias. Reapresentar um token ja rotacionado (fora de uma janela de 10s para corridas entre abas) encerra todas as sessoes do usuario. A chamada periodica a `POST /api/cleanup` tambem remove refresh tokens expirados.

---

## Autor

**Braian de Liz da Silva**
