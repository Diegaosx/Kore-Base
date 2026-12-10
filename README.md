# Kore Base — Enterprise Full-Stack Monorepo Foundation

![Kore Base — Enterprise Full-Stack Foundation](./assets/kore-base-banner.jpg)

Fundação full-stack corporativa em **Monorepo (`npm workspaces`)** construída com **TypeScript, Express, React 19, Vite 6, Tailwind CSS 4, PostgreSQL 16+ (`pg` nativo + auto-migrations com fallback zero-config), Redis + BullMQ (`ioredis` + workers reais com fallback em memória), RBAC + Multi-Tenant Organizations & Convites de Equipe, Chaves de API com Escopo (`kb_live_...`), Sessões por Dispositivo & Rotating Refresh Tokens (detecção de roubo/reuso), TOTP 2FA + Códigos de Backup, Login Social OAuth 2.0 PKCE (Google & GitHub), Magic Link & Verificação de E-mail, Object Storage S3 / Cloudflare R2, Feature Flags Dinâmicas, Multi-idiomas (`pt-BR`, `es`, `en`), Gateway Multi-LLM (Google Gemini, OpenRouter, Meta Llama), SEO Técnico e GEO (Generative Engine Optimization)**.

Projetada para funcionar como **base universal**: o painel administrativo (`apps/admin`) e a Core API (`apps/api`) permanecem padronizados e blindados, enquanto o frontend público (`apps/web`) escala de forma independente — desde uma landing page estática de altíssima velocidade até um grande e-commerce ou marketplace SSR/ISR.

---

## Sumário

1. [Arquitetura de Workspaces (Monorepo)](#1-arquitetura-de-workspaces-monorepo)
2. [Topologias de Deploy (Landing Page vs. Marketplace)](#2-topologias-de-deploy-landing-page-vs-marketplace)
3. [Segurança Corporativa Implementada](#3-segurança-corporativa-implementada)
4. [Matriz de Controle de Acesso (RBAC)](#4-matriz-de-controle-de-acesso-rbac)
5. [Engenharia de Desempenho](#5-engenharia-de-desempenho)
6. [SEO Técnico](#6-seo-técnico)
7. [GEO — Generative Engine Optimization](#7-geo--generative-engine-optimization)
8. [Variáveis de Ambiente (`.env`)](#8-variáveis-de-ambiente-env)
9. [Comandos de Desenvolvimento, Testes e Build](#9-comandos-de-desenvolvimento-testes-e-build)
10. [Como Substituir `apps/web` por Astro ou Next.js](#10-como-substituir-appsweb-por-astro-ou-nextjs)
11. [Diretrizes Obrigatórias para Agentes de IA e IDEs](#11-diretrizes-obrigatórias-para-agentes-de-ia-e-ides)

---

## 1. Arquitetura de Workspaces (Monorepo)

O repositório separa responsabilidades em **quatro pacotes independentes** conectados por contratos TypeScript compartilhados:

```text
kore-base/
├── assets/
│   └── kore-base-banner.jpg             # Identidade visual e banner oficial do repositório
├── packages/
│   └── shared/                          # @kore-base/shared — Contratos TS e i18n (pt-BR, es, en)
│       └── src/
│           ├── types.ts                 # User, UserRole, AuditLog, InfrastructureStatus, PublicPlatformStatus
│           └── i18n.ts                  # Dicionários completos em Português, Espanhol e Inglês
├── apps/
│   ├── web/                             # @kore-base/web — Frontend Público Plugável (porta 4000)
│   │   ├── public/                      # og-image.jpg (1200x630), ícones PWA, manifest.webmanifest
│   │   ├── scripts/build-web.mjs        # Gera simultaneamente SSG estático (dist/) + servidor SSR/ISR (build/)
│   │   └── src/
│   │       ├── server.ts                # Servidor SSR/ISR com cache em memória + webhook /webhooks/revalidate
│   │       └── templates/public-pages.ts# HTML5 semântico (0 KB JS cliente), JSON-LD, /docs, sitemap e llms.txt
│   ├── admin/                           # @kore-base/admin — Painel Administrativo Isolado (porta 3000)
│   │   ├── index.html                   # Bloqueio permanente de indexação (noindex, nofollow, noarchive)
│   │   ├── vite.config.ts               # Code-splitting manualChunks + proxy Same-Origin /api -> :3001
│   │   └── src/
│   │       ├── App.tsx                  # Lazy-loading de rotas autenticadas + logout com revogação
│   │       ├── api.ts                   # Cliente HTTP Same-Origin / Cross-Origin configurável
│   │       └── components/              # AuthSplitScreen, DashboardView, WorkspaceView, UsersManagementView, SettingsView, ProfileView
│   └── api/                             # @kore-base/api — Core API, Segurança & Filas (porta 3001 dev / 3000 prod)
│       ├── scripts/build-server.mjs     # Compilador esbuild -> build/server.js (NODE_ENV=production forçado)
│       └── src/
│           ├── server.ts                # Express blindado, JWT + Refresh Rotativo, API Keys, Orgs, RBAC, CORS e rotas /api/*
│           ├── config/env.ts            # Validador fail-fast de variáveis e segredos criptográficos
│           ├── security/crypto-shield.ts# Scrypt assíncrono, JWT HS256 (tv + sid), API Keys kb_live_, RateLimiter, HMAC rawBody
│           ├── db/postgres-schema.sql   # DDL PostgreSQL 16+ (users, user_sessions, organizations, api_keys, audit_logs...)
│           ├── db/pg-driver.ts          # Pool nativo `pg` + runner transacional idempotente (`schema_migrations`)
│           ├── db/repository.ts         # Repositório híbrido (PostgreSQL nativo ou store atômico local zero-config)
│           ├── infra/queue-cache.ts     # Driver híbrido `ioredis` + `bullmq` Queue/Worker com fallback em memória
│           ├── services/llm-gateway.ts  # Gateway server-side (Google Gemini singleton, OpenRouter, Meta Llama)
│           └── services/mail-service.ts # Disparo transacional assíncrono via Resend ou SMTP
├── scripts/
│   └── dev-all.mjs                      # Orquestrador de desenvolvimento simultâneo (api + admin + web)
├── .github/workflows/ci.yml             # Pipeline CI (npm ci, npm audit, lint nos 4 workspaces, test, build)
├── .env.example                         # Contrato completo de variáveis documentadas
└── AI_ARCHITECTURE_GUIDE.md             # Guia de contexto arquitetural para assistentes de IA
```

### Fluxo entre as Camadas

```text
Visitantes / Googlebot / GPTBot ──────► apps/web (www.dominio.com)
                                         ├── HTML5 SSR/SSG no 1º byte (index, follow)
                                         ├── /docs, /robots.txt, /sitemap.xml, /llms.txt
                                         └── Consome GET /api/public/status + recebe POST /webhooks/revalidate

Administradores e Clientes ───────────► apps/admin (admin.dominio.com)
                                         ├── SPA React 19 + Vite 6 (noindex, nofollow)
                                         ├── Zero exposição de código no site público
                                         └── Proxy Same-Origin (/api/*) + Cookie HttpOnly SameSite=Strict
                                                       │
                                                       ▼
                                        apps/api (Core API + BullMQ Workers)
                                         ├── crypto-shield (Async Scrypt, JWT HS256 + tokenVersion, Rate Limit)
                                         ├── PostgreSQL 16+ + Redis / BullMQ Opcional
                                         └── Multi-LLM (Gemini, OpenRouter, Llama) + Mail (Resend / SMTP)
```

---

## 2. Topologias de Deploy (Landing Page vs. Marketplace)

O monorepo suporta **dois modos de produção** controlados apenas por configuração, sem reescrever código:

| Critério | Modo 1: Enxuto / Unificado (Landing Page, Institucional, SaaS Inicial) | Modo 2: Distribuído (Grande E-commerce, Marketplace, Alto Tráfego) |
| :--- | :--- | :--- |
| **Site Público (`apps/web`)** | Exportação estática `apps/web/dist/` em CDN gratuita (Cloudflare Pages / Vercel) | Cluster SSR/ISR (`apps/web/build/web-server.js` ou Next.js) atrás de CDN Edge |
| **Painel + API** | **Mesmo container** (`SERVE_ADMIN_STATIC=true`): `apps/api` serve `apps/admin/dist` + `/api/*` em `admin.dominio.com` | Containers separados (`SERVE_ADMIN_STATIC=false`) + Workers BullMQ dedicados |
| **Roteamento `/api` no Admin** | Nativo no mesmo processo Express (zero CORS, zero `OPTIONS`) | Proxy reverso (Cloudflare / Nginx / Traefik) roteando `admin.dominio.com/api/* -> api` |
| **Custo e Isolamento** | 1 VPS / 1 serviço Railway + CDN estática | Escala horizontal independente por camada |

> **Recomendação de Arquitetura (Zero CORS no Modo Distribuído):** Mesmo quando `apps/admin` e `apps/api` rodam em máquinas ou containers separados, rotear `admin.dominio.com/api/*` pelo proxy reverso mantém o painel e a API na **mesma origem** perante o navegador — preservando cookies `SameSite=Strict` e eliminando a latência de requisições preflight `OPTIONS`.

---

## 3. Segurança Corporativa Implementada

1. **Isolamento de Superfície de Ataque (Blast Radius) e Cookies:**
   - `apps/web` não possui acesso ao banco, não carrega `JWT_SECRET`, não expõe chaves de LLM e não inclui nenhum componente ou rota de `apps/admin`.
   - Cookies de sessão (`kore_session`) são emitidos com `HttpOnly; Path=/api; SameSite=Strict; Secure` sem atributo `Domain=` amplo, impedindo envio cruzado para o site público.
2. **Validação Fail-Fast de Segredos (`apps/api/src/config/env.ts`):**
   - Em produção (`NODE_ENV=production`), o servidor recusa inicializar se `JWT_SECRET` ou `WEBHOOK_SECRET` tiverem menos de 32 caracteres ou contiverem valores de exemplo. Em desenvolvimento, segredos aleatórios efêmeros são gerados por sessão.
3. **Proteção Total do Fluxo de Recuperação de Senha:**
   - Tokens de recuperação (`kr_...`, 192 bits de entropia) jamais são gravados em texto puro (apenas hash `SHA-256` com expiração de 30 minutos e invalidação de tokens anteriores).
   - O campo `devPreviewToken` é estritamente bloqueado em produção (`!IS_PRODUCTION && AUTH_DEV_TOKEN_PREVIEW`).
4. **Build Compilado de Produção sem Dev Server:**
   - `apps/api/scripts/build-server.mjs` empacota o backend em `apps/api/build/server.js` injetando `process.env.NODE_ENV ||= 'production'` na primeira linha. O Vite nunca é carregado em produção.
5. **Eliminação de Credenciais Padrão em Produção:**
   - Usuários de demonstração só existem fora de produção (`SEED_DEMO_DATA`). Em produção, um banco vazio exige `ADMIN_BOOTSTRAP_EMAIL` e `ADMIN_BOOTSTRAP_PASSWORD`, e o servidor aborta o boot caso detecte senha pública padrão em conta administrativa. Os botões de preenchimento rápido são removidos do bundle JS de produção via dead-code elimination (`import.meta.env.DEV`).
6. **Derivação Assíncrona `scrypt` e Teto Anti-DoS:**
   - `crypto.scrypt` assíncrono (`N=16384, r=8, p=1`, chave de 64 bytes, salt de 16 bytes) não bloqueia o Event Loop do Node.js e rejeita imediatamente senhas acima de `128` caracteres.
   - Política de senha mínima configurável (`PASSWORD_MIN_LENGTH=10`, exigindo letras e números). Criação de usuário sem senha gera credencial criptográfica aleatória (`generateStrongPassword`).
7. **Revogação Instantânea de Sessão (`tokenVersion`):**
   - Todo JWT `HS256` carrega o claim `tv` (`tokenVersion`). Logout (`POST /api/auth/logout`), troca de senha, redefinição por token, alteração de e-mail, mudança de papel ou suspensão incrementam `tokenVersion`, invalidando todos os tokens emitidos anteriormente.
8. **Defesa Anti-Enumeração:**
   - Login e cadastro executam `verifyAgainstDummyHash` quando o e-mail não existe (igualando o tempo de CPU do `scrypt`), retornam mensagens uniformes e disparam e-mails de recuperação em background sem bloquear o tempo de resposta HTTP.
9. **Rate Limiting Limitado em Memória (IP + Identidade) e Anti-Spoofing:**
   - `app.set('trust proxy', env.TRUST_PROXY)` impede falsificação de `X-Forwarded-For`.
   - `RateLimiter` de janela deslizante com varredura periódica e teto de chaves (`maxKeys`) protege globalmente por IP, de forma estrita em `/api/auth/*` e individualmente por conta (`email`) contra ataques distribuídos de credential stuffing.
10. **Cabeçalhos HTTP Blindados e CORS Estrito:**
    - `Content-Security-Policy` (`script-src 'none'` em `apps/web`; `script-src 'self'` em `apps/admin`), `Strict-Transport-Security` (HSTS 2 anos + `preload`), `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, remoção de `X-Powered-By` e validação de `Origin` contra `ALLOWED_ORIGINS`.
11. **Webhooks `HMAC-SHA256` em `rawBody` + Guarda Anti-Replay:**
    - Assinaturas verificadas diretamente sobre o buffer binário recebido (`req.rawBody`) com tolerância de 300 segundos e `ReplayGuard` que rejeita reenvios idênticos (`409 Conflict`).
12. **Validação Binária de Uploads, Filas e Trava do Último Admin:**
    - `validateFileUpload` exige correspondência entre MIME, extensão, nome livre de Path Traversal e cabeçalho binário real (`magicBytesHex`).
    - Filas BullMQ validadas por allowlist (`isKnownQueue`) e payload limitado a `8 KB`.
    - Proteção de integridade impede que um administrador exclua, suspenda ou rebaixe a própria conta ou o último administrador ativo do sistema.
13. **Privacidade e Conformidade LGPD / GDPR:**
    - Tentativas de login/recuperação com contas desconhecidas e registros de envio de e-mail mascaram endereços (`maskEmail`: `ra***@kore.dev`), com retenção limitada (`AUDIT_LOG_MAX_ENTRIES`) e zero requisições externas a servidores de fontes de terceiros.
14. **Autenticação de 2 Fatores (`TOTP RFC 6238`) + Criptografia `AES-256-GCM` em Repouso:**
    - Segredos TOTP são armazenados criptografados com `AES-256-GCM`, exibidos via QR Code SVG (`data:image/svg+xml`) compatível com Google Authenticator, Authy e 1Password, protegidos contra replay de janela (`twoFactorLastStep`), acompanhados de **8 códigos de backup de uso único** salvos com hash `SHA-256` e política opcional *"Exigir 2FA para Administradores"*.
15. **Login Social OAuth 2.0 com `PKCE (S256)` + Vinculação Segura:**
    - Provedores **Google** e **GitHub** com `code_challenge_method=S256`, cookie de `state` assinado (`HttpOnly; SameSite=Lax`), ticket de handoff de uso único (60s, sem expor JWT na URL), exigência de e-mail verificado pelo provedor e sandbox local zero-config (`OAUTH_DEV_SANDBOX`, desativado automaticamente em produção).
16. **Magic Link Passwordless & Verificação de E-mail:**
    - Tokens únicos de 192 bits (`ml_...` com expiração de 15 min e `ev_...` com expiração de 30 min) armazenados exclusivamente como hash `SHA-256`, respeitando a exigência de 2FA quando habilitada na conta.
17. **Object Storage S3-Compatível (`AWS Signature V4`) + Fallback Local:**
    - Suporte nativo sem SDK pesado para **Cloudflare R2**, **AWS S3**, **MinIO** e **Supabase Storage** (`STORAGE_DRIVER=s3`), com fallback automático atômico em `.data/uploads/` (`STORAGE_DRIVER=local`), extraindo `magicBytesHex` diretamente do buffer binário e servindo arquivos locais com `Content-Security-Policy: default-src 'none'; sandbox`.
18. **Feature Flags em Tempo Real & Configurações Dinâmicas da Vitrine:**
    - Módulo administrativo (`SettingsView.tsx` / `PATCH /api/settings`) para controlar `registrationEnabled`, `socialLoginEnabled`, `magicLinkEnabled`, `requireAdminMfa`, `maintenanceMode`, faixa de aviso e títulos da vitrine pública, disparando revalidação automática via webhook `HMAC-SHA256` em `apps/web`.
19. **Sessões por Dispositivo & Rotating Refresh Tokens com Detecção de Reuso (`kore_refresh`):**
    - Cada autenticação registra uma sessão individual (`sid` no JWT + cookie `kore_refresh` `HttpOnly; SameSite=Strict` com validade configurável via `REFRESH_TOKEN_EXPIRES_DAYS`).
    - `POST /api/auth/refresh` rotaciona o refresh token a cada uso guardando o hash anterior (`previousTokenHash`): se um token já rotacionado for reapresentado (sinal de roubo de credencial), a sessão daquele dispositivo é **revogada instantaneamente** e auditada (`AUTH_REFRESH_TOKEN_REUSE_DETECTED`). Usuários visualizam e encerram sessões individuais ou todos os outros dispositivos em `ProfileView.tsx`.
20. **Organizações Multi-Tenant (`free | pro | enterprise`) & Convites por E-mail (`oi_...`):**
    - Isolamento por organização/loja com papéis `owner | admin | member | seller`, proteção do proprietário e convites vinculados estritamente ao e-mail convidado (`SHA-256` em repouso + disparo transacional via `mailService`).
21. **Chaves de API de Máquina com Escopo (`kb_live_...`):**
    - Emitidas uma única vez, armazenadas apenas como hash `SHA-256` + prefixo de identificação, autenticadas via `X-API-Key` ou `Authorization: Bearer kb_live_...`, bloqueadas em rotas interativas de credenciais (`requireInteractiveSession`) e restritas granularmente por rota (`requireScope`: `metrics:read`, `users:read`, `storage:write`, `llm:execute`, `webhooks:trigger`).
22. **Drivers Reais PostgreSQL (`pg`) e Redis / BullMQ (`ioredis` + `bullmq`):**
    - Quando `POSTGRES_ENABLED=true`, `pg-driver.ts` conecta via `pg.Pool` (`DATABASE_URL` ou variáveis `POSTGRES_*`) e aplica automaticamente migrações SQL idempotentes registradas em `schema_migrations`. Quando `REDIS_ENABLED=true` e `BULLMQ_ENABLED=true`, `queue-cache.ts` opera cache real via `ioredis` e processa filas reais com `Queue` e `Worker` do BullMQ, mantendo fallback local zero-config quando `false`.

---

## 4. Matriz de Controle de Acesso (RBAC, Multi-Tenant & Scoped API Keys)

| Recurso / Endpoint | Público | Cliente (`client`) | Administrador (`admin`) | API Key (`kb_live_...`) |
| :--- | :--- | :--- | :--- | :--- |
| `GET /healthz` e `GET /api/public/status` | Permitido | Permitido | Permitido | Permitido |
| `POST /api/auth/{login,register,refresh,forgot-password,reset-password}` | Permitido (Rate-Limited) | Permitido | Permitido | N/A |
| `GET /api/auth/me` e `POST /api/auth/logout` | `401` | Permitido | Permitido | Permitido (`me`) |
| `GET / DELETE /api/profile/sessions*` | `401` | Permitido (interativo) | Permitido (interativo) | Bloqueado (`403`) |
| `GET / POST /api/organizations*` | `401` | Permitido (`owner/admin` convida) | Permitido (`?all=true`) | Apenas leitura (`GET`) |
| `GET / POST / DELETE /api/api-keys*` | `401` | Escopos `metrics:read`, `storage:write` | Todos os 5 escopos | Bloqueado (`403`) |
| `GET /api/dashboard/metrics` (`days` em `{7,14,30}`) | `401` | Permitido | Permitido | Escopo `metrics:read` |
| `POST / DELETE /api/storage/*` | `401` | Próprios arquivos | Todos os arquivos | Escopo `storage:write` |
| `GET / POST / PATCH / DELETE /api/users` | `401` | Bloqueado (`403`) | Permitido (trava último admin) | `GET` com `users:read` (Admin) |
| `POST /api/infra/llm/execute` e `POST /api/infra/revalidate` | `401` | Bloqueado (`403`) | Permitido | `llm:execute` / `webhooks:trigger` |
| `GET /api/logs` e `PATCH /api/settings` | `401` | Bloqueado (`403`) | Permitido | Bloqueado (`403`) |
| `POST /api/webhooks/ingest` e `POST /webhooks/revalidate` | Apenas `HMAC-SHA256` | Apenas `HMAC-SHA256` | Apenas `HMAC-SHA256` | Apenas `HMAC-SHA256` |

---

## 5. Engenharia de Desempenho

- **Vitrine Pública Zero-JS (`apps/web`):** Entrega HTML5 e CSS crítico inline no primeiro byte (`0 KB` de JavaScript obrigatório no navegador), garantindo LCP instantâneo e INP zero. Inclui cache ISR em memória (`X-Cache: HIT | MISS`, `stale-while-revalidate`) invalidado sob demanda via `POST /webhooks/revalidate`.
- **Code-Splitting no Painel (`apps/admin`):** `DashboardView`, `UsersManagementView` e `ProfileView` são carregados sob demanda via `React.lazy` + `Suspense`, com `manualChunks` separando `react-vendor` e `icons`. O bundle inicial da aplicação fica em **~11 kB gzip**.
- **Fontes Auto-Hospedadas (`Fontsource WOFF2`):** `Plus Jakarta Sans Variable` e `JetBrains Mono` são servidas localmente em subsets WOFF2 com `font-display: swap`, eliminando round-trips bloqueantes para `fonts.googleapis.com`.
- **Compressão e Cache HTTP Imutável:** Middleware `compression` (gzip) ativo na API e no servidor web; assets com hash (`/assets/*`) recebem `Cache-Control: public, max-age=31536000, immutable`.
- **Persistência Atômica Não Bloqueante:** Múltiplas escritas dentro de `250ms` são consolidadas em uma única gravação assíncrona atômica (`arquivo.tmp` + `rename`), com flush síncrono garantido no encerramento gracioso (`SIGINT`/`SIGTERM`).
- **Timeouts Determinísticos e Singleton SDK:** Todas as chamadas externas (`Resend`, `OpenRouter`, `Llama`, `Gemini`, webhooks) usam `AbortSignal.timeout` e instância singleton do `GoogleGenAI`.

---

## 6. SEO Técnico

1. **Separação Estrita de Domínios Indexáveis vs. Privados:**
   - `apps/web` (`www.dominio.com`): `meta robots="index, follow, max-image-preview:large, max-snippet:-1"`.
   - `apps/admin` (`admin.dominio.com`) e `apps/api` (`api.dominio.com`): `X-Robots-Tag: noindex, nofollow, noarchive` em todas as respostas e `/robots.txt` com `Disallow: /`.
2. **HTML Semântico no Primeiro Byte (SSR & SSG):** Crawlers recebem `<h1>`, `<main>`, `<section>`, `<article>` e FAQs completas sem precisar executar JavaScript.
3. **Internacionalização Indexável (`hreflang`):** Rotas dedicadas `/` (`pt-BR`), `/es` (`es`) e `/en` (`en`) com tags `<link rel="canonical">`, `<link rel="alternate" hreflang="...">`, `x-default` e redirecionamento canônico `301` de `/pt-BR` para `/`.
4. **Eliminação Total de Soft-404:** Rotas inexistentes retornam status HTTP `404` real com `X-Robots-Tag: noindex, nofollow` tanto no HTML público quanto em `/api/*`.
5. **Open Graph, Twitter Cards e PWA Metadata:** Imagem social `1200x630` (`/og-image.jpg`), ícones vetoriais e PNG (`/favicon.svg`, `/favicon-48.png`, `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`) e `/manifest.webmanifest`.
6. **Dados Estruturados (`JSON-LD @graph`):** Grafo completo com `Organization`, `WebSite`, `SoftwareApplication` e `FAQPage` na vitrine, além de `TechArticle` em `/docs`.

---

## 7. GEO — Generative Engine Optimization

O `apps/web` implementa nativamente os padrões de visibilidade e citação para motores generativos (ChatGPT / SearchGPT, Claude, Perplexity, Google AI Overviews):

- **`/llms.txt` e `/llms-full.txt`:** Resumo executivo padronizado e especificação técnica completa em Markdown limpo para ingestão direta por agentes de IA e pipelines RAG.
- **Política Explícita para Crawlers de IA (`AI_CRAWLERS_POLICY`):** O `/robots.txt` declara diretivas individuais para `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `Google-Extended`, `ClaudeBot`, `anthropic-ai`, `PerplexityBot`, `CCBot` e `Applebot-Extended` (`allow` por padrão para máxima visibilidade GEO, ou `block` via variável de ambiente).
- **Página de Referência Citável (`/docs`):** Documento HTML estático com parágrafos autocontidos, tabelas comparativas, versão explícita, licença e timestamp `<time datetime="...">` estruturado como `TechArticle`.
- **Consistência Canônica de Entidade:** Padronização do nome **`Kore Base`** em todos os manifests, títulos, schemas JSON-LD e arquivos `llms.txt`.

---

## 8. Variáveis de Ambiente (`.env`)

Copie `.env.example` para `.env` na raiz do monorepo:

- **Topologia & Portas:** `NODE_ENV`, `API_PORT` (`3001` dev / `3000` prod), `ADMIN_PORT` (`3000`), `WEB_PORT` (`4000`), `APP_URL`, `ADMIN_URL`, `PUBLIC_WEB_URL`, `API_INTERNAL_URL`, `SERVE_ADMIN_STATIC`, `REVALIDATE_WEBHOOK_URL`, `TRUST_PROXY`.
- **Segurança & Auth:** `JWT_SECRET` (obrigatório em prod, `>= 32` chars), `JWT_EXPIRES_IN_SECONDS`, `REFRESH_TOKEN_EXPIRES_DAYS`, `WEBHOOK_SECRET` (obrigatório em prod, `>= 32` chars), `PASSWORD_MIN_LENGTH`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`, `AUTH_RATE_LIMIT_MAX_REQUESTS`, `AUTH_IDENTITY_WINDOW_MS`, `AUTH_IDENTITY_MAX_ATTEMPTS`, `ALLOWED_ORIGINS`, `AUTH_DEV_TOKEN_PREVIEW`.
- **OAuth 2.0 PKCE & Object Storage:** `OAUTH_DEV_SANDBOX`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI`, `STORAGE_DRIVER` (`local` | `s3`), `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`.
- **Seed, Bootstrap & GEO:** `SEED_DEMO_DATA`, `ADMIN_BOOTSTRAP_NAME`, `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`, `AUDIT_LOG_MAX_ENTRIES`, `AI_CRAWLERS_POLICY` (`allow` | `block`).
- **PostgreSQL (`pg` nativo) & Redis/BullMQ (`ioredis` + `bullmq`):** `POSTGRES_ENABLED`, `DATABASE_URL`, `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_SSL`, `POSTGRES_POOL_MAX`, `REDIS_ENABLED`, `BULLMQ_ENABLED`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `BULLMQ_PREFIX`, `BULLMQ_CONCURRENCY`.
- **Multi-LLM & E-mail:** `LLM_TIMEOUT_MS`, `GEMINI_API_KEY`, `GEMINI_DEFAULT_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_DEFAULT_MODEL`, `LLAMA_API_BASE_URL`, `LLAMA_API_KEY`, `LLAMA_DEFAULT_MODEL`, `MAIL_TIMEOUT_MS`, `MAIL_PROVIDER`, `MAIL_FROM`, `RESEND_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`.

> **Credenciais de Demonstração (Apenas Desenvolvimento Local — `SEED_DEMO_DATA=true`):**
> - **Administrador:** `admin@kore.dev` / `Admin@123456`
> - **Cliente:** `cliente@kore.dev` / `Cliente@123456`

---

## 9. Comandos de Desenvolvimento, Testes e Build

```bash
# 1. Instalar dependências de todos os workspaces
npm install

# 2. Iniciar os 3 serviços simultaneamente em desenvolvimento:
#    - Core API:     http://localhost:3001
#    - Painel Admin: http://localhost:3000 (com proxy /api -> :3001)
#    - Site Público: http://localhost:4000 (SSR + SEO + GEO)
npm run dev

# Executar serviços individualmente em desenvolvimento
npm run dev:api
npm run dev:admin
npm run dev:web

# 3. Verificar tipagem TypeScript nos 4 workspaces (@kore-base/shared, api, admin, web)
npm run lint

# 4. Executar suíte de testes unitários de criptografia, JWT, RBAC, Rate Limit e Webhooks
npm test

# 5. Gerar builds de produção de todos os workspaces:
#    - apps/admin/dist/          (SPA otimizada e dividida em chunks)
#    - apps/api/build/server.js  (Core API compilada com NODE_ENV=production)
#    - apps/web/dist/            (Exportação estática SSG pronta para CDN)
#    - apps/web/build/web-server.js (Servidor SSR/ISR com revalidação via webhook)
npm run build

# 6. Iniciar servidores compilados de produção (requer JWT_SECRET e WEBHOOK_SECRET definidos)
npm run start:api
npm run start:web

# 7. Auditar vulnerabilidades em dependências de produção
npm run audit:prod
```

---

## 10. Como Substituir `apps/web` por Astro ou Next.js

Como toda a autenticação, regras de negócio, banco e painel administrativo vivem em `apps/api` e `apps/admin`, você pode substituir `apps/web` a qualquer momento conforme a natureza do projeto:

1. **Para Landing Pages, Portais Institucionais e Blogs:** Mantenha o `apps/web` atual (SSG/SSR ultra-leve) ou inicialize um projeto **Astro** em `apps/web` mantendo `"name": "@kore-base/web"`.
2. **Para E-commerces e Grandes Marketplaces:** Inicialize um projeto **Next.js (App Router)** em `apps/web`:
   - Adicione `"@kore-base/shared": "*"` nas dependências para compartilhar tipos com `apps/api`.
   - Consuma endpoints públicos da API em Server Components com `fetch(..., { next: { tags: ['catalog'] } })`.
   - Crie um Route Handler `app/webhooks/revalidate/route.ts` validando o cabeçalho `X-Webhook-Signature` (`HMAC-SHA256` com `WEBHOOK_SECRET`) enviado por `POST /api/infra/revalidate` do painel `Kore-Base` e chame `revalidateTag('catalog')` / `revalidatePath(...)`.

---

## 11. Diretrizes Obrigatórias para Agentes de IA e IDEs

Consulte [`AI_ARCHITECTURE_GUIDE.md`](./AI_ARCHITECTURE_GUIDE.md) antes de modificar o repositório. Regras inegociáveis:

1. **Isolamento de Segredos e Camadas:** Jamais exponha chaves de API ou segredos em `packages/shared`, `apps/admin` ou no cliente de `apps/web`, e jamais importe componentes de `apps/admin` dentro de `apps/web`.
2. **RBAC e Auditoria:** Toda rota administrativa em `apps/api` deve exigir `requireAuth, requireAdmin` e registrar `dbRepo.appendAuditLog(...)`.
3. **Banco de Dados e Filas:** Novas tabelas ou colunas devem ser adicionadas em `apps/api/src/db/postgres-schema.sql`; Redis e BullMQ devem permanecer opcionais com fallback funcional em memória.
4. **Padrão Visual e i18n:** **ZERO Emojis**, **ZERO Subtítulos acima de títulos (`<h1>`/`<h2>`)**, uso obrigatório de `tabular-nums` (`font-mono`) em métricas/contadores e tradução completa nos 3 idiomas (`pt-BR`, `es`, `en`) em `packages/shared/src/i18n.ts`.
