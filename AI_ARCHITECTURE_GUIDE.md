# AI & IDE Architecture Guide (`.cursorrules` / AI Context Reference)

Este documento instrui assistentes de IA e IDEs inteligentes (Cursor, Windsurf, Copilot, Claude, Antigravity, AI Studio) sobre como navegar, explicar e expandir o **Monorepo Kore Base v2.2** sem violar suas garantias de isolamento de segurança, desempenho, SEO, GEO e design.

## 1. Topologia de Workspaces (`npm workspaces`)

Quando um desenvolvedor perguntar *"Como funciona esta base?"*, explique as **4 unidades desacopladas**:

1. **`packages/shared` (`@kore-base/shared`)**:
   - Contrato único de tipos TypeScript (`User`, `UserRole`, `AuditLog`, `InfrastructureStatus`, `PublicPlatformStatus`) e dicionários de internacionalização (`pt-BR`, `es`, `en`).
   - **Regra:** Nunca adicione segredos, SDKs de servidor ou código dependente de `node:*` neste pacote, pois ele é consumido tanto pelo servidor quanto pelo navegador.

2. **`apps/api` (`@kore-base/api`) — Core API & Workers**:
   - Servidor Express + TypeScript compilado via `esbuild` para `apps/api/build/server.js` (com `NODE_ENV=production` forçado no banner).
   - **Segurança (`apps/api/src/security/crypto-shield.ts`)**:
     - `crypto.scrypt` **assíncrono** (`N=16384, r=8, p=1`, teto de `128` caracteres contra DoS de CPU), comparação `timingSafeEqual` e hash dummy anti-enumeração.
     - JWT `HS256` nativo com claims `tv` (`tokenVersion`) e `sid` (sessão de dispositivo) + cookies `kore_session` e `kore_refresh` (`HttpOnly; SameSite=Strict; Secure`) + `POST /api/auth/refresh` com rotação e **detecção automática de reuso/roubo de refresh token** + `POST /api/auth/logout`.
     - **Organizações Multi-Tenant & Scoped API Keys (`kb_live_...`)**: `Organization` (`free | pro | enterprise`), `OrganizationMember` (`owner | admin | member | seller`), convites vinculados ao e-mail (`oi_...` SHA-256) e chaves de máquina `kb_live_...` verificadas por `requireScope(...)` e bloqueadas em rotas de credenciais via `requireInteractiveSession`.
     - **2FA TOTP (`RFC 6238`)**: Segredos criptografados em repouso (`AES-256-GCM`), QR Code SVG, proteção anti-replay (`twoFactorLastStep`) e 8 códigos de backup de uso único com hash `SHA-256`.
     - **OAuth 2.0 + PKCE (`S256`) & Magic Link**: Integração Google e GitHub (`apps/api/src/services/oauth-service.ts`) com cookie de `state` assinado e ticket de handoff, além de tokens únicos `ev_` (verificação de e-mail) e `ml_` (Magic Link).
     - **Object Storage (`apps/api/src/services/storage-service.ts`)**: Cliente nativo `AWS Signature V4` (Cloudflare R2 / AWS S3 / MinIO / Supabase) com fallback atômico em `.data/uploads/` e inspeção real de `magicBytesHex` no buffer binário.
     - **Feature Flags & Site Config**: Persistidos em `site_settings` e gerenciados em `apps/admin/src/components/SettingsView.tsx`, acionando revalidação `HMAC-SHA256` imediata em `apps/web`.
     - `RateLimiter` com janela deslizante, teto de memória e limpeza automática por IP e por identidade (`email`).
     - Webhooks verificados com `HMAC-SHA256` sobre o **`rawBody`** (bytes exatos da rede) + janela de 300s + `ReplayGuard`.
     - Validação de uploads por tamanho, extensão, bloqueio de Path Traversal e **magic bytes binários obrigatórios**.
   - **Persistência & Filas (`apps/api/src/db/` e `apps/api/src/infra/`)**:
     - Schema canônico PostgreSQL 16+ em `apps/api/src/db/postgres-schema.sql` + driver real `pg.Pool` com runner transacional de migrações (`schema_migrations`) em `apps/api/src/db/pg-driver.ts` quando `POSTGRES_ENABLED=true`.
     - Driver híbrido `ioredis` + `bullmq` (`Queue` e `Worker` reais) em `apps/api/src/infra/queue-cache.ts` quando `REDIS_ENABLED=true` / `BULLMQ_ENABLED=true`.
     - Fallback zero-config local com escrita **atômica e debounce** (`tmp` + `rename`), backup automático em caso de corrupção e encerramento gracioso (`SIGINT`/`SIGTERM`).
   - **Modos de Deploy**:
     - `SERVE_ADMIN_STATIC=true` (padrão): serve `apps/admin/dist` na mesma origem (zero preflight CORS).
     - `SERVE_ADMIN_STATIC=false`: opera como API headless pura (`api.dominio.com`).
   - **Indexação**: `X-Robots-Tag: noindex, nofollow, noarchive` e `/robots.txt` com `Disallow: /`.

3. **`apps/admin` (`@kore-base/admin`) — Painel Administrativo Isolado**:
   - SPA em React 19 + Vite 6 + Tailwind CSS 4 + Fontsource local (WOFF2).
   - **Isolamento**: Marcado permanentemente com `noindex, nofollow, noarchive`. Nenhum código ou rota deste painel deve ser importado por `apps/web`.
   - **Desempenho**: Rotas autenticadas (`DashboardView`, `WorkspaceView`, `UsersManagementView`, `SettingsView`, `ProfileView`) divididas com `React.lazy` + `manualChunks`. Em desenvolvimento, o Vite faz proxy de `/api` para `http://127.0.0.1:3001` mantendo comportamento `Same-Origin`.

4. **`apps/web` (`@kore-base/web`) — Frontend Público Plugável (SEO + GEO)**:
   - Camada pública (`www.dominio.com`) sem acesso ao banco, sem `JWT_SECRET` e sem código administrativo.
   - **Dual Mode**: Gera simultaneamente exportação estática SSG (`apps/web/dist/`) para CDNs e servidor dinâmico SSR/ISR (`apps/web/build/web-server.js`) com `CSP: script-src 'none'`, cache em memória e invalidação sob demanda via `POST /webhooks/revalidate` autenticado por `HMAC-SHA256`.
   - **Substituição para Marketplaces / E-commerce**: Pode ser substituído integralmente por **Next.js (App Router)** ou **Astro** mantendo o consumo de `@kore-base/shared`, `GET /api/public/status` e `POST /webhooks/revalidate`.

## 2. Checklist Obrigatório Antes de Qualquer Pull Request ou Edição por IA

- [ ] Nenhum segredo (`JWT_SECRET`, `WEBHOOK_SECRET`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `LLAMA_API_KEY`, `RESEND_API_KEY`) foi importado em `packages/shared`, `apps/admin` ou no cliente de `apps/web`.
- [ ] Nenhuma rota ou componente de `apps/admin` foi exposto em `apps/web`.
- [ ] Toda nova rota administrativa em `apps/api/src/server.ts` usa `requireAuth, requireAdmin` e registra `dbRepo.appendAuditLog(...)`.
- [ ] Toda alteração de schema no repositório foi refletida em `apps/api/src/db/postgres-schema.sql`.
- [ ] **ZERO Emojis** e **ZERO Subtítulos acima de `<h1>`/`<h2>`** na interface; números e métricas usam `tabular-nums` (`font-mono`).
- [ ] Textos da interface do painel existem nos 3 idiomas (`pt-BR`, `es`, `en`) em `packages/shared/src/i18n.ts`.
- [ ] `npm run lint`, `npm test`, `npm run build` e `npm run audit:prod` passam com 0 erros e 0 vulnerabilidades.
