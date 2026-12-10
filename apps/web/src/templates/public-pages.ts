import { Locale, PublicPlatformStatus } from '@kore-base/shared';

const LAST_UPDATED_ISO = '2026-12-10';
const REPO_URL = 'https://github.com/Diegaosx/Kore-Base';

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface PublicLocaleCopy {
  locale: Locale;
  ogLocale: string;
  canonicalPath: string;
  title: string;
  description: string;
  heroHeading: string;
  heroLead: string;
  ctaAdminLabel: string;
  ctaDocsLabel: string;
  statusOperational: string;
  architectureHeading: string;
  workspaces: Array<{ name: string; path: string; summary: string }>;
  pillarsHeading: string;
  pillars: Array<{ title: string; detail: string }>;
  faqHeading: string;
  faqs: Array<{ question: string; answer: string }>;
  footerNote: string;
}

export const PUBLIC_COPY: Record<Locale, PublicLocaleCopy> = {
  'pt-BR': {
    locale: 'pt-BR',
    ogLocale: 'pt_BR',
    canonicalPath: '/',
    title: 'Kore Base — Arquitetura Monorepo Corporativa com RBAC, Multi-LLM, SEO e GEO',
    description:
      'Fundação full-stack corporativa em Monorepo (TypeScript, Express e React 19) separando Site Público (SSR/SSG, SEO e GEO), Painel Admin isolado (RBAC) e Core API com JWT revogável, PostgreSQL 16+, Redis/BullMQ e Gateway Multi-LLM.',
    heroHeading: 'Kore Base',
    heroLead:
      'Fundação full-stack corporativa em Monorepo projetada para escalar desde uma landing page de alta conversão até um grande marketplace, isolando o Frontend Público (SEO/GEO), o Painel Administrativo (RBAC) e a Core API.',
    ctaAdminLabel: 'Abrir Painel Administrativo',
    ctaDocsLabel: 'Documentação de Arquitetura',
    statusOperational: 'API Operacional',
    architectureHeading: 'Topologia de Workspaces Independentes',
    workspaces: [
      {
        name: '@kore-base/web',
        path: 'apps/web',
        summary:
          'Frontend público SSR/SSG com 0 KB de JS obrigatório no cliente, cache ISR revalidado por webhook HMAC-SHA256, JSON-LD, hreflang, sitemap.xml e llms.txt. Substituível por Astro ou Next.js.',
      },
      {
        name: '@kore-base/admin',
        path: 'apps/admin',
        summary:
          'Console administrativo SPA em React 19 e Vite 6 com noindex estrito, code-splitting por rota, fontes WOFF2 locais e isolamento total de sessão (Same-Origin / HttpOnly).',
      },
      {
        name: '@kore-base/api',
        path: 'apps/api',
        summary:
          'Core API em Express + TypeScript com scrypt assíncrono, JWT HS256 revogável (tokenVersion), RBAC, PostgreSQL 16+, Redis/BullMQ opcional, Gateway Multi-LLM e trilha de auditoria LGPD.',
      },
      {
        name: '@kore-base/shared',
        path: 'packages/shared',
        summary:
          'Contratos TypeScript e dicionários de internacionalização (pt-BR, es, en) compartilhados ponta a ponta sem duplicação entre API, Admin e Site Público.',
      },
    ],
    pillarsHeading: 'Garantias de Segurança, Desempenho, SEO e GEO',
    pillars: [
      {
        title: 'Isolamento de Blast Radius e Sessão',
        detail:
          'O visitante público nunca baixa bundles do painel administrativo. Cookies HttpOnly SameSite=Strict ficam restritos ao domínio do console, blindando administradores contra scripts externos.',
      },
      {
        title: 'Criptografia Assíncrona e Revogação Instantânea',
        detail:
          'Senhas derivadas via crypto.scrypt assíncrono (limite de 128 caracteres), equalização de tempo contra enumeração e revogação imediata de sessões via tokenVersion.',
      },
      {
        title: 'Gateway Multi-LLM Isolado no Backend',
        detail:
          'Integração nativa com Google Gemini (@google/genai), OpenRouter e Meta Llama protegida por timeouts determinísticos e sem exposição de chaves no navegador.',
      },
      {
        title: 'Indexação Nativa para Motores de Busca e IA',
        detail:
          'HTML semântico entregue no primeiro byte sem depender de JavaScript, acompanhado de JSON-LD (@graph), /docs estático, /llms.txt, /llms-full.txt e política explícita para crawlers de IA.',
      },
    ],
    faqHeading: 'Perguntas Frequentes',
    faqs: [
      {
        question: 'O que é o Kore Base?',
        answer:
          'Kore Base é um monorepo corporativo em TypeScript composto por quatro workspaces (@kore-base/api, @kore-base/admin, @kore-base/web e @kore-base/shared) que fornece autenticação blindada, RBAC, PostgreSQL 16+, filas opcionais Redis/BullMQ, gateway Multi-LLM e frontend público otimizado para SEO e GEO.',
      },
      {
        question: 'Por que o frontend público é separado do painel administrativo?',
        answer:
          'Separar apps/web de apps/admin elimina vazamento de rotas administrativas no bundle público, isola cookies HttpOnly por origem, permite políticas distintas de CSP e WAF e entrega HTML SSR/SSG instantâneo na CDN sem afetar a CPU da API ou dos workers.',
      },
      {
        question: 'Posso substituir apps/web por Next.js ou Astro para criar um marketplace?',
        answer:
          'Sim. Basta substituir a pasta apps/web por um projeto Next.js (App Router com SSR/ISR) ou Astro consumindo @kore-base/shared, os endpoints públicos da API e o webhook assinado HMAC-SHA256 para revalidação sob demanda.',
      },
      {
        question: 'Quais provedores de LLM e bancos de dados são suportados?',
        answer:
          'O Kore Base utiliza PostgreSQL 16+ como banco relacional padrão (com store transacional atômico local para desenvolvimento), Redis e BullMQ opcionais para cache e filas, e suporta Google Gemini, OpenRouter e Meta Llama exclusivamente no servidor.',
      },
    ],
    footerNote: 'Licença Apache-2.0 · Arquitetura Monorepo Corporativa',
  },
  es: {
    locale: 'es',
    ogLocale: 'es_ES',
    canonicalPath: '/es',
    title: 'Kore Base — Arquitectura Monorepo Empresarial con RBAC, Multi-LLM, SEO y GEO',
    description:
      'Fundación full-stack empresarial en Monorepo (TypeScript, Express y React 19) que separa Sitio Público (SSR/SSG, SEO y GEO), Panel Admin aislado (RBAC) y Core API con JWT revocable, PostgreSQL 16+, Redis/BullMQ y Gateway Multi-LLM.',
    heroHeading: 'Kore Base',
    heroLead:
      'Fundación full-stack empresarial en Monorepo diseñada para escalar desde una landing page hasta un marketplace de alto tráfico, aislando el Frontend Público (SEO/GEO), el Panel Administrativo (RBAC) y la Core API.',
    ctaAdminLabel: 'Abrir Panel Administrativo',
    ctaDocsLabel: 'Documentación de Arquitectura',
    statusOperational: 'API Operativa',
    architectureHeading: 'Topología de Workspaces Independientes',
    workspaces: [
      {
        name: '@kore-base/web',
        path: 'apps/web',
        summary:
          'Frontend público SSR/SSG con 0 KB de JS obligatorio en cliente, caché ISR revalidada por webhook HMAC-SHA256, JSON-LD, hreflang, sitemap.xml y llms.txt.',
      },
      {
        name: '@kore-base/admin',
        path: 'apps/admin',
        summary:
          'Consola administrativa SPA en React 19 y Vite 6 con noindex estricto, code-splitting por ruta, fuentes WOFF2 locales y aislamiento de sesión.',
      },
      {
        name: '@kore-base/api',
        path: 'apps/api',
        summary:
          'Core API en Express + TypeScript con scrypt asíncrono, JWT HS256 revocable (tokenVersion), RBAC, PostgreSQL 16+, Redis/BullMQ opcional y Gateway Multi-LLM.',
      },
      {
        name: '@kore-base/shared',
        path: 'packages/shared',
        summary:
          'Contratos TypeScript e internacionalización (pt-BR, es, en) compartidos entre API, Admin y Sitio Público.',
      },
    ],
    pillarsHeading: 'Garantías de Seguridad, Rendimiento, SEO y GEO',
    pillars: [
      {
        title: 'Aislamiento de Superficie de Ataque',
        detail:
          'El sitio público nunca descarga código del panel administrativo y las cookies HttpOnly SameSite=Strict permanecen aisladas en el dominio de administración.',
      },
      {
        title: 'Criptografía Asíncrona y Revocación Inmediata',
        detail:
          'Contraseñas con crypto.scrypt asíncrono, tiempos igualados contra enumeración y revocación instantánea de tokens mediante tokenVersion.',
      },
      {
        title: 'Gateway Multi-LLM en Servidor',
        detail:
          'Integración nativa con Google Gemini, OpenRouter y Meta Llama con timeouts estrictos y cero exposición de claves en el navegador.',
      },
      {
        title: 'Indexación Nativa para Buscadores e IA',
        detail:
          'HTML semántico en el primer byte con JSON-LD (@graph), /docs estático, /llms.txt, /llms-full.txt y reglas explícitas para bots de IA.',
      },
    ],
    faqHeading: 'Preguntas Frecuentes',
    faqs: [
      {
        question: '¿Qué es Kore Base?',
        answer:
          'Kore Base es un monorepo empresarial en TypeScript dividido en @kore-base/api, @kore-base/admin, @kore-base/web y @kore-base/shared para construir plataformas seguras con RBAC, PostgreSQL 16+, colas BullMQ y Multi-LLM.',
      },
      {
        question: '¿Por qué separar el frontend público del panel administrativo?',
        answer:
          'Permite aplicar políticas de seguridad estrictas (CSP, WAF, cookies aisladas y noindex) al panel admin mientras el sitio público escala en CDN con SSR/SSG para máximo SEO y GEO.',
      },
      {
        question: '¿Puedo reemplazar apps/web por Next.js o Astro?',
        answer:
          'Sí. apps/web es un módulo desacoplado que puede sustituirse por Next.js o Astro consumiendo @kore-base/shared y los webhooks HMAC-SHA256 de revalidación.',
      },
      {
        question: '¿Qué motores de IA y bases de datos soporta?',
        answer:
          'Soporta PostgreSQL 16+, Redis + BullMQ opcionales, y ejecución en servidor para Google Gemini, OpenRouter y Meta Llama.',
      },
    ],
    footerNote: 'Licencia Apache-2.0 · Arquitectura Monorepo Empresarial',
  },
  en: {
    locale: 'en',
    ogLocale: 'en_US',
    canonicalPath: '/en',
    title: 'Kore Base — Enterprise Monorepo Foundation with RBAC, Multi-LLM, SEO & GEO',
    description:
      'Enterprise full-stack TypeScript monorepo separating the Public Web (SSR/SSG, SEO & GEO), isolated Admin Console (RBAC SPA), and Core API with revocable HS256 JWTs, PostgreSQL 16+, optional Redis/BullMQ, and Multi-LLM Gateway.',
    heroHeading: 'Kore Base',
    heroLead:
      'Enterprise full-stack monorepo engineered to scale from a high-converting landing page to a high-volume marketplace by isolating the Public Web (SEO/GEO), Admin Console (RBAC), and Core API.',
    ctaAdminLabel: 'Open Admin Console',
    ctaDocsLabel: 'Architecture Documentation',
    statusOperational: 'API Operational',
    architectureHeading: 'Decoupled Workspace Topology',
    workspaces: [
      {
        name: '@kore-base/web',
        path: 'apps/web',
        summary:
          'SSR/SSG public frontend shipping 0 KB mandatory client JS, HMAC-SHA256 webhook ISR cache revalidation, JSON-LD, hreflang, sitemap.xml, and llms.txt. Drop-in replaceable by Astro or Next.js.',
      },
      {
        name: '@kore-base/admin',
        path: 'apps/admin',
        summary:
          'Isolated React 19 + Vite 6 Admin SPA enforcing strict noindex, route-level code splitting, self-hosted WOFF2 fonts, and Same-Origin HttpOnly sessions.',
      },
      {
        name: '@kore-base/api',
        path: 'apps/api',
        summary:
          'Express + TypeScript Core API featuring async scrypt, revocable HS256 JWTs (tokenVersion), RBAC, PostgreSQL 16+, optional Redis/BullMQ, Multi-LLM Gateway, and LGPD-aware audit trails.',
      },
      {
        name: '@kore-base/shared',
        path: 'packages/shared',
        summary:
          'End-to-end TypeScript contracts and i18n dictionaries (pt-BR, es, en) shared across API, Admin, and Public Web.',
      },
    ],
    pillarsHeading: 'Security, Performance, SEO & GEO Guarantees',
    pillars: [
      {
        title: 'Blast-Radius & Cookie Isolation',
        detail:
          'Public visitors never download admin routes or bundles. HttpOnly SameSite=Strict cookies remain bound to the admin origin, protecting privileged sessions from storefront scripts.',
      },
      {
        title: 'Non-Blocking Crypto & Instant Revocation',
        detail:
          'Async crypto.scrypt password hashing (128-char DoS cap), dummy-hash timing equalization, and immediate session revocation via tokenVersion.',
      },
      {
        title: 'Server-Side Multi-LLM Gateway',
        detail:
          'Unified backend adapter for Google Gemini (@google/genai), OpenRouter, and Meta Llama with strict AbortSignal timeouts and zero browser key leakage.',
      },
      {
        title: 'First-Byte Search & AI Crawlability',
        detail:
          'Pure semantic HTML delivered on first byte alongside @graph JSON-LD, static /docs reference, /llms.txt, /llms-full.txt, and explicit AI crawler directives.',
      },
    ],
    faqHeading: 'Frequently Asked Questions',
    faqs: [
      {
        question: 'What is Kore Base?',
        answer:
          'Kore Base is an enterprise TypeScript monorepo (@kore-base/api, @kore-base/admin, @kore-base/web, and @kore-base/shared) combining hardened authentication, RBAC, PostgreSQL 16+, optional Redis/BullMQ queues, a server-side Multi-LLM gateway, and an SEO/GEO-ready public web layer.',
      },
      {
        question: 'Why separate the public website from the admin console?',
        answer:
          'Decoupling apps/web from apps/admin keeps administrative code out of public bundles, isolates HttpOnly cookies and CSP/WAF rules per origin, and lets the public site scale independently on Edge/CDN with SSR/SSG.',
      },
      {
        question: 'Can I replace apps/web with Next.js or Astro for a marketplace?',
        answer:
          'Yes. apps/web is modular by design: replace it with Next.js (SSR/ISR) or Astro while importing @kore-base/shared types and receiving HMAC-SHA256 cache-revalidation webhooks from @kore-base/api.',
      },
      {
        question: 'Which databases, queues, and LLMs are supported?',
        answer:
          'Kore Base targets PostgreSQL 16+ (with an atomic local development store), optional Redis + BullMQ workers, and server-side Google Gemini, OpenRouter, and Meta Llama inference.',
      },
    ],
    footerNote: 'Apache-2.0 License · Enterprise Monorepo Foundation',
  },
};

const AI_CRAWLER_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'Google-Extended',
  'ClaudeBot',
  'anthropic-ai',
  'PerplexityBot',
  'CCBot',
  'Applebot-Extended',
];

export function buildPublicJsonLd(copy: PublicLocaleCopy, publicWebUrl: string): string {
  const canonicalUrl = `${publicWebUrl}${copy.canonicalPath === '/' ? '/' : copy.canonicalPath}`;
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${publicWebUrl}/#organization`,
        name: 'Kore Base',
        url: `${publicWebUrl}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${publicWebUrl}/icon-512.png`,
          width: 512,
          height: 512,
        },
        sameAs: [REPO_URL],
      },
      {
        '@type': 'WebSite',
        '@id': `${publicWebUrl}/#website`,
        url: `${publicWebUrl}/`,
        name: 'Kore Base',
        publisher: { '@id': `${publicWebUrl}/#organization` },
        inLanguage: ['pt-BR', 'es', 'en'],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${publicWebUrl}/#software`,
        name: 'Kore Base',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Cross-platform (Node.js 20+, Linux, Windows, macOS, Docker)',
        url: canonicalUrl,
        image: `${publicWebUrl}/og-image.jpg`,
        author: { '@id': `${publicWebUrl}/#organization` },
        license: 'https://www.apache.org/licenses/LICENSE-2.0',
        softwareVersion: '2.0.0',
        dateModified: LAST_UPDATED_ISO,
        inLanguage: copy.locale,
        description: copy.description,
        featureList: [
          'Modular Monorepo (@kore-base/api, @kore-base/admin, @kore-base/web, @kore-base/shared)',
          'RBAC (Administrator and Client roles) with isolated Admin SPA',
          'Revocable HS256 JWT (tokenVersion) + HttpOnly SameSite=Strict cookies',
          'Async scrypt password hashing with anti-enumeration timing equalization',
          'Server-side Multi-LLM Gateway (Google Gemini, OpenRouter, Meta Llama)',
          'PostgreSQL 16+ DDL & optional Redis + BullMQ worker queues',
          'Raw-body HMAC-SHA256 webhooks with ReplayGuard & on-demand ISR cache revalidation',
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        inLanguage: copy.locale,
        mainEntity: copy.faqs.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

export function renderPublicLandingHtml(params: {
  locale: Locale;
  publicWebUrl: string;
  adminConsoleUrl: string;
  apiStatus?: PublicPlatformStatus | null;
}): string {
  const copy = PUBLIC_COPY[params.locale];
  const webUrl = params.publicWebUrl.replace(/\/+$/, '');
  const adminUrl = params.adminConsoleUrl.replace(/\/+$/, '');
  const canonicalUrl = `${webUrl}${copy.canonicalPath === '/' ? '/' : copy.canonicalPath}`;
  const ogImageUrl = `${webUrl}/og-image.jpg`;
  const jsonLd = buildPublicJsonLd(copy, webUrl);
  const versionLabel = params.apiStatus?.version ? `v${params.apiStatus.version}` : 'v2.1.0';
  const isMaintenance = params.apiStatus?.status === 'maintenance';
  const dynamicHeadline = params.apiStatus?.headlines?.[params.locale]?.trim();
  const effectiveHeroHeading = dynamicHeadline || copy.heroHeading;
  const announcementText = params.apiStatus?.announcementBanner?.trim() || '';
  const supportEmail = params.apiStatus?.supportEmail?.trim() || '';

  const workspaceCards = copy.workspaces
    .map(
      (ws) => `
        <article class="card">
          <div class="card-head">
            <h3 class="card-title">${escapeHtml(ws.name)}</h3>
            <code class="badge">${escapeHtml(ws.path)}</code>
          </div>
          <p class="card-text">${escapeHtml(ws.summary)}</p>
        </article>`
    )
    .join('');

  const pillarCards = copy.pillars
    .map(
      (p) => `
        <article class="card">
          <h3 class="card-title">${escapeHtml(p.title)}</h3>
          <p class="card-text">${escapeHtml(p.detail)}</p>
        </article>`
    )
    .join('');

  const faqRows = copy.faqs
    .map(
      (f) => `
        <div class="faq-item">
          <h3 class="faq-q">${escapeHtml(f.question)}</h3>
          <p class="faq-a">${escapeHtml(f.answer)}</p>
        </div>`
    )
    .join('');

  return `<!doctype html>
<html lang="${copy.locale}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0f172a" />
    <title>${escapeHtml(copy.title)}</title>
    <meta name="description" content="${escapeHtml(copy.description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="alternate" hreflang="pt-BR" href="${escapeHtml(`${webUrl}/`)}" />
    <link rel="alternate" hreflang="es" href="${escapeHtml(`${webUrl}/es`)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(`${webUrl}/en`)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(`${webUrl}/`)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Kore Base" />
    <meta property="og:locale" content="${copy.ogLocale}" />
    <meta property="og:locale:alternate" content="pt_BR" />
    <meta property="og:locale:alternate" content="es_ES" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:title" content="${escapeHtml(copy.title)}" />
    <meta property="og:description" content="${escapeHtml(copy.description)}" />
    <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Kore Base — Enterprise Monorepo Foundation" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(copy.title)}" />
    <meta name="twitter:description" content="${escapeHtml(copy.description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
    <script type="application/ld+json">${jsonLd}</script>
    <style>
      *,*::before,*::after{box-sizing:border-box}
      body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.6;-webkit-font-smoothing:antialiased}
      .container{max-width:1040px;margin:0 auto;padding:0 24px}
      .topbar{border-bottom:1px solid #e2e8f0;background:#fff}
      .topbar-inner{display:flex;align-items:center;justify-content:space-between;padding:16px 0;gap:16px;flex-wrap:wrap}
      .brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#0f172a;font-weight:700;font-size:1rem}
      .brand-mark{width:28px;height:28px;border-radius:7px;background:#0f172a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-family:ui-monospace,monospace;font-size:0.8rem}
      .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
      .nav{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:0.84rem}
      .nav a{color:#475569;text-decoration:none;font-weight:500}
      .nav a:hover,.nav a.active{color:#0f172a;text-decoration:underline;text-underline-offset:4px}
      .status-pill{display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;border:1px solid #cbd5e1;padding:4px 10px;border-radius:999px;font-size:0.75rem;color:#0f172a}
      .dot{width:7px;height:7px;border-radius:50%;background:#0f172a}
      .announce{background:#0f172a;color:#f8fafc;font-size:0.82rem;padding:9px 16px;text-align:center;font-weight:500}
      .announce-warn{background:#7c2d12;color:#ffedd5}
      .hero{padding:64px 0 48px;border-bottom:1px solid #e2e8f0}
      h1{font-size:clamp(2.1rem,4vw,3rem);line-height:1.12;letter-spacing:-0.03em;margin:0 0 16px}
      .lead{font-size:1.08rem;color:#334155;max-width:780px;margin:0 0 28px}
      .actions{display:flex;gap:12px;flex-wrap:wrap}
      .btn-primary{background:#0f172a;color:#fff;text-decoration:none;padding:11px 20px;border-radius:7px;font-size:0.9rem;font-weight:600}
      .btn-primary:hover{background:#1e293b}
      .btn-secondary{background:#fff;color:#0f172a;border:1px solid #cbd5e1;text-decoration:none;padding:11px 20px;border-radius:7px;font-size:0.9rem;font-weight:600}
      .btn-secondary:hover{background:#f1f5f9}
      section{padding:44px 0;border-bottom:1px solid #e2e8f0}
      h2{font-size:1.35rem;letter-spacing:-0.015em;margin:0 0 20px}
      .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px}
      .card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:20px}
      .card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
      .card-title{margin:0 0 8px;font-size:0.98rem;font-weight:700;color:#0f172a}
      .card-head .card-title{margin:0}
      .badge{font-family:ui-monospace,monospace;font-size:0.75rem;background:#f1f5f9;color:#334155;padding:2px 8px;border-radius:5px}
      .card-text{margin:0;font-size:0.88rem;color:#475569;line-height:1.55}
      .faq-list{display:grid;gap:16px}
      .faq-item{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:18px 20px}
      .faq-q{margin:0 0 6px;font-size:0.96rem;font-weight:700}
      .faq-a{margin:0;font-size:0.88rem;color:#475569}
      footer{padding:28px 0 44px;font-size:0.82rem;color:#64748b;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
      footer a{color:#334155;text-decoration:underline;text-underline-offset:3px;margin-left:12px}
    </style>
  </head>
  <body>
    ${
      isMaintenance
        ? `<div class="announce announce-warn" role="status">Maintenance mode active — public services are temporarily restricted.</div>`
        : announcementText
          ? `<div class="announce" role="status">${escapeHtml(announcementText)}</div>`
          : ''
    }
    <header class="topbar">
      <div class="container topbar-inner">
        <a href="${copy.canonicalPath}" class="brand">
          <span class="brand-mark">K</span>
          <span>Kore Base</span>
          <span class="badge mono">${escapeHtml(versionLabel)}</span>
        </a>
        <nav class="nav" aria-label="Primary">
          <span class="status-pill mono"><span class="dot"></span>${escapeHtml(isMaintenance ? 'Maintenance' : copy.statusOperational)}</span>
          <a href="/" class="${copy.locale === 'pt-BR' ? 'active' : ''}">PT-BR</a>
          <a href="/es" class="${copy.locale === 'es' ? 'active' : ''}">ES</a>
          <a href="/en" class="${copy.locale === 'en' ? 'active' : ''}">EN</a>
          <a href="/docs">Docs</a>
          <a href="/llms.txt">llms.txt</a>
        </nav>
      </div>
    </header>

    <main class="container">
      <section class="hero">
        <h1>${escapeHtml(effectiveHeroHeading)}</h1>
        <p class="lead">${escapeHtml(copy.heroLead)}</p>
        <div class="actions">
          <a class="btn-primary" href="${escapeHtml(adminUrl)}">${escapeHtml(copy.ctaAdminLabel)}</a>
          <a class="btn-secondary" href="/docs">${escapeHtml(copy.ctaDocsLabel)}</a>
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.architectureHeading)}</h2>
        <div class="grid">${workspaceCards}
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.pillarsHeading)}</h2>
        <div class="grid">${pillarCards}
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.faqHeading)}</h2>
        <div class="faq-list">${faqRows}
        </div>
      </section>
    </main>

    <footer class="container">
      <span>Kore Base · ${escapeHtml(copy.footerNote)}${supportEmail ? ` · ${escapeHtml(supportEmail)}` : ''}</span>
      <div>
        <a href="/docs">/docs</a>
        <a href="/sitemap.xml">/sitemap.xml</a>
        <a href="/robots.txt">/robots.txt</a>
        <a href="/llms-full.txt">/llms-full.txt</a>
        <a href="${REPO_URL}">GitHub</a>
      </div>
    </footer>
  </body>
</html>`;
}

export function renderPublicDocsHtml(publicWebUrl: string, adminConsoleUrl: string): string {
  const webUrl = publicWebUrl.replace(/\/+$/, '');
  const adminUrl = adminConsoleUrl.replace(/\/+$/, '');
  const canonicalUrl = `${webUrl}/docs`;
  const articleLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: 'Kore Base Monorepo — Documentação Técnica de Segurança, Desempenho, SEO e GEO',
    description:
      'Referência técnica completa do Monorepo Kore Base (@kore-base/api, @kore-base/admin, @kore-base/web, @kore-base/shared): isolamento de segurança, JWT HS256 revogável, scrypt assíncrono, PostgreSQL 16+, Redis/BullMQ e Multi-LLM.',
    datePublished: '2026-12-01',
    dateModified: LAST_UPDATED_ISO,
    inLanguage: 'pt-BR',
    author: { '@type': 'Organization', name: 'Kore Base', url: `${webUrl}/` },
    publisher: { '@type': 'Organization', name: 'Kore Base', url: `${webUrl}/` },
    mainEntityOfPage: canonicalUrl,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0f172a" />
    <title>Documentação Técnica e Monorepo — Kore Base</title>
    <meta name="description" content="Especificação técnica completa da arquitetura Monorepo Kore Base: isolamento entre Site Público, Painel Admin e Core API, segurança, RBAC, PostgreSQL 16+, BullMQ, SEO e GEO." />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Kore Base" />
    <meta property="og:title" content="Documentação Técnica e Monorepo — Kore Base" />
    <meta property="og:description" content="Especificação técnica do Monorepo Kore Base: segurança, desempenho, SEO, GEO e workspaces." />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(`${webUrl}/og-image.jpg`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${articleLd}</script>
    <style>
      *,*::before,*::after{box-sizing:border-box}
      body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.65}
      .wrap{max-width:900px;margin:0 auto;padding:44px 24px 72px}
      header{border-bottom:1px solid #e2e8f0;padding-bottom:24px;margin-bottom:32px}
      h1{font-size:2rem;line-height:1.2;margin:0 0 12px;letter-spacing:-0.02em}
      h2{font-size:1.25rem;margin:36px 0 12px;letter-spacing:-0.01em}
      p,li{color:#334155;font-size:0.96rem}
      code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#e2e8f0;padding:2px 6px;border-radius:4px;font-size:0.86em;color:#0f172a;font-variant-numeric:tabular-nums}
      table{width:100%;border-collapse:collapse;margin:16px 0;background:#fff;border:1px solid #e2e8f0;font-size:0.89rem}
      th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #e2e8f0}
      th{background:#f1f5f9;font-weight:600;color:#0f172a}
      .meta{font-size:0.82rem;color:#64748b;display:flex;gap:16px;flex-wrap:wrap;margin-top:12px}
      .nav{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:24px}
      .btn{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:8px 14px;border-radius:6px;font-size:0.85rem;font-weight:500}
      .links a{color:#0f172a;font-size:0.85rem;margin-right:14px}
    </style>
  </head>
  <body>
    <div class="wrap">
      <nav class="nav" aria-label="Documentação">
        <div class="links">
          <a href="/">Início (PT-BR)</a>
          <a href="/es">Español</a>
          <a href="/en">English</a>
          <a href="/llms.txt">llms.txt</a>
          <a href="/llms-full.txt">llms-full.txt</a>
        </div>
        <a class="btn" href="${escapeHtml(adminUrl)}">Painel Admin</a>
      </nav>

      <article>
        <header>
          <h1>Kore Base — Arquitetura Monorepo, Segurança, SEO e GEO</h1>
          <p>O Kore Base organiza projetos corporativos em quatro workspaces NPM desacoplados (<code>@kore-base/api</code>, <code>@kore-base/admin</code>, <code>@kore-base/web</code> e <code>@kore-base/shared</code>), permitindo escalar o site público desde uma landing page estática até um marketplace SSR/ISR sem expor a superfície administrativa.</p>
          <div class="meta">
            <span>Repositório: <a href="${REPO_URL}">Diegaosx/Kore-Base</a></span>
            <span>Versão: <code>2.0.0</code></span>
            <span>Atualizado em: <time datetime="${LAST_UPDATED_ISO}">${LAST_UPDATED_ISO}</time></span>
            <span>Licença: Apache-2.0</span>
          </div>
        </header>

        <section>
          <h2>1. Separação de Camadas e Workspaces</h2>
          <table>
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Domínio típico</th>
                <th>Indexação</th>
                <th>Responsabilidade</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>apps/web</code></td>
                <td><code>www.dominio.com</code></td>
                <td><code>index, follow</code></td>
                <td>Vitrine pública SSR/SSG, JSON-LD, hreflang, sitemap, llms.txt e cache ISR com webhook HMAC.</td>
              </tr>
              <tr>
                <td><code>apps/admin</code></td>
                <td><code>admin.dominio.com</code></td>
                <td><code>noindex, nofollow</code></td>
                <td>Console SPA React 19 + Vite 6 com code-splitting, RBAC visual e fontes WOFF2 locais.</td>
              </tr>
              <tr>
                <td><code>apps/api</code></td>
                <td><code>api.dominio.com</code></td>
                <td><code>noindex, nofollow</code></td>
                <td>Autenticação JWT HS256 + scrypt, RBAC, PostgreSQL 16+, BullMQ/Redis, Multi-LLM e auditoria.</td>
              </tr>
              <tr>
                <td><code>packages/shared</code></td>
                <td>Interno (build-time)</td>
                <td>N/A</td>
                <td>Tipagens TypeScript e dicionários i18n compartilhados entre os três aplicativos.</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>2. Controles Críticos de Segurança</h2>
          <ul>
            <li><strong>Sessões Revogáveis e Isoladas:</strong> JWT <code>HS256</code> com claim <code>tv</code> (<code>tokenVersion</code>) combinado com cookie <code>HttpOnly; SameSite=Strict; Secure</code> restrito à origem administrativa.</li>
            <li><strong>Hashing Assíncrono e Anti-Enumeração:</strong> <code>crypto.scrypt</code> assíncrono (N=16384, r=8, p=1), limite de 128 caracteres, comparação em tempo constante e hash dummy para contas inexistentes.</li>
            <li><strong>Cabeçalhos e CORS:</strong> <code>Content-Security-Policy</code> estrita (<code>script-src 'none'</code> no site público e <code>script-src 'self'</code> no admin), <code>HSTS</code>, <code>COOP/CORP</code>, <code>Permissions-Policy</code> e allowlist de origens.</li>
            <li><strong>Webhooks e Uploads:</strong> Verificação <code>HMAC-SHA256</code> sobre <code>rawBody</code> com janela de 300s e guarda anti-replay, além de checagem obrigatória de magic bytes em arquivos.</li>
          </ul>
        </section>

        <section>
          <h2>3. Desempenho, SEO e GEO</h2>
          <ul>
            <li><strong>Zero JS Obrigatório na Vitrine:</strong> <code>apps/web</code> entrega HTML5 completo no primeiro byte com cache em memória e revalidação instantânea via <code>POST /webhooks/revalidate</code>.</li>
            <li><strong>Code-Splitting e Persistência Atômica:</strong> <code>apps/admin</code> divide rotas com <code>React.lazy</code> (~11 kB gzip inicial) e <code>apps/api</code> grava estado local com escrita atômica e debounce.</li>
            <li><strong>Pronto para Motores Generativos:</strong> Publicação nativa de <code>/llms.txt</code>, <code>/llms-full.txt</code>, <code>FAQPage</code>, <code>SoftwareApplication</code>, <code>TechArticle</code> e controle explícito de bots via <code>AI_CRAWLERS_POLICY</code>.</li>
          </ul>
        </section>
      </article>
    </div>
  </body>
</html>`;
}

export function renderPublicRobotsTxt(
  publicWebUrl: string,
  aiPolicy: 'allow' | 'block'
): string {
  const webUrl = publicWebUrl.replace(/\/+$/, '');
  const lines: string[] = [
    '# Kore Base Public Web — Search & Generative Engine Policy',
    'User-agent: *',
    'Allow: /',
    'Allow: /es',
    'Allow: /en',
    'Allow: /docs',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    'Disallow: /webhooks/',
    '',
  ];

  for (const bot of AI_CRAWLER_AGENTS) {
    lines.push(`User-agent: ${bot}`);
    if (aiPolicy === 'allow') {
      lines.push('Allow: /');
      lines.push('Allow: /docs');
      lines.push('Allow: /llms.txt');
      lines.push('Allow: /llms-full.txt');
      lines.push('Disallow: /webhooks/');
    } else {
      lines.push('Disallow: /');
    }
    lines.push('');
  }

  lines.push(`Sitemap: ${webUrl}/sitemap.xml`);
  return lines.join('\n') + '\n';
}

export function renderPublicSitemapXml(publicWebUrl: string): string {
  const webUrl = publicWebUrl.replace(/\/+$/, '');
  const entries = [
    { loc: `${webUrl}/`, priority: '1.0', changefreq: 'weekly', localized: true },
    { loc: `${webUrl}/es`, priority: '0.9', changefreq: 'weekly', localized: true },
    { loc: `${webUrl}/en`, priority: '0.9', changefreq: 'weekly', localized: true },
    { loc: `${webUrl}/docs`, priority: '0.9', changefreq: 'weekly', localized: false },
  ];

  const alternates = [
    `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${escapeHtml(`${webUrl}/`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="es" href="${escapeHtml(`${webUrl}/es`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(`${webUrl}/en`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(`${webUrl}/`)}" />`,
  ].join('\n');

  const nodes = entries
    .map(
      (e) =>
        `  <url>\n` +
        `    <loc>${escapeHtml(e.loc)}</loc>\n` +
        `    <lastmod>${LAST_UPDATED_ISO}</lastmod>\n` +
        `    <changefreq>${e.changefreq}</changefreq>\n` +
        `    <priority>${e.priority}</priority>\n` +
        (e.localized ? `${alternates}\n` : '') +
        `  </url>`
    )
    .join('\n');

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${nodes}\n` +
    `</urlset>\n`
  );
}

export function renderPublicLlmsTxt(publicWebUrl: string): string {
  const webUrl = publicWebUrl.replace(/\/+$/, '');
  return `# Kore Base

> Kore Base is an open-source enterprise TypeScript monorepo (@kore-base/api, @kore-base/admin, @kore-base/web, and @kore-base/shared). It separates the public SEO/GEO web experience from the non-indexed RBAC Admin Console and the hardened Express/PostgreSQL/BullMQ/Multi-LLM Core API.

## Canonical Facts

- Entity Name: Kore Base
- Version: 2.0.0 (${LAST_UPDATED_ISO})
- Architecture: Modular NPM Workspaces Monorepo (\`apps/web\`, \`apps/admin\`, \`apps/api\`, \`packages/shared\`)
- License: Apache-2.0
- Repository: ${REPO_URL}
- Stack: Node.js 20+, TypeScript, Express 4, React 19, Vite 6, Tailwind CSS 4, PostgreSQL 16+, optional Redis & BullMQ
- Server-Side LLM Providers: Google Gemini (\`@google/genai\`), OpenRouter, Meta Llama

## Key Public URLs

- [Home (pt-BR)](${webUrl}/): Public architecture overview and FAQ in Portuguese.
- [Home (Español)](${webUrl}/es): Public architecture overview in Spanish.
- [Home (English)](${webUrl}/en): Public architecture overview in English.
- [Technical Documentation](${webUrl}/docs): Static zero-JS HTML specification of workspaces, security controls, RBAC, and SEO/GEO.
- [Complete LLM Context](${webUrl}/llms-full.txt): Full technical reference for AI assistants and RAG pipelines.
`;
}

export function renderPublicLlmsFullTxt(publicWebUrl: string): string {
  const webUrl = publicWebUrl.replace(/\/+$/, '');
  return `# Kore Base Monorepo — Full Technical Reference (llms-full.txt)

Last updated: ${LAST_UPDATED_ISO}
Version: 2.0.0
Canonical Public URL: ${webUrl}/
Documentation URL: ${webUrl}/docs
Repository: ${REPO_URL}
License: Apache-2.0

## 1. Monorepo Workspace Topology

1. \`packages/shared\` (\`@kore-base/shared\`): Shared TypeScript domain models (\`User\`, \`UserRole\`, \`AuditLog\`, \`InfrastructureStatus\`, \`PublicPlatformStatus\`) and tri-lingual i18n dictionaries (\`pt-BR\`, \`es\`, \`en\`).
2. \`apps/api\` (\`@kore-base/api\`): Hardened Express Core API. Owns scrypt password hashing, HS256 JWT issuance/revocation (\`tokenVersion\`), RBAC enforcement, PostgreSQL 16+ persistence, optional Redis/BullMQ queues, server-side Multi-LLM inference (Google Gemini, OpenRouter, Meta Llama), Resend/SMTP password recovery, and signed HMAC-SHA256 cache-revalidation webhooks.
3. \`apps/admin\` (\`@kore-base/admin\`): Isolated React 19 + Vite 6 Admin Console SPA. Strictly marked \`noindex, nofollow, noarchive\`, route-split via \`React.lazy\`, self-hosted WOFF2 fonts, and connected via same-origin \`/api\` proxy.
4. \`apps/web\` (\`@kore-base/web\`): Pluggable Public Web layer (SSR/ISR server + static SSG export). Ships 0 KB mandatory client JS, strict \`script-src 'none'\` CSP, localized \`hreflang\` routes (\`/\`, \`/es\`, \`/en\`), \`@graph\` JSON-LD, \`/docs\`, \`/robots.txt\`, \`/sitemap.xml\`, and \`POST /webhooks/revalidate\` for instant HMAC-authenticated cache invalidation. Can be replaced by Astro or Next.js for complex storefronts or marketplaces.

## 2. Security Controls Summary

- Mandatory 32+ char production secrets (\`JWT_SECRET\`, \`WEBHOOK_SECRET\`); fail-fast startup validation.
- Async \`crypto.scrypt\` (N=16384, r=8, p=1, 128-char cap) + \`crypto.timingSafeEqual\` + dummy-hash anti-enumeration.
- \`tokenVersion\` claim in JWT + \`HttpOnly; SameSite=Strict; Secure\` cookie + \`POST /api/auth/logout\`.
- Memory-bounded sliding-window rate limiting per IP and per account identity + configurable \`TRUST_PROXY\`.
- Last-active-admin lockout guard on user demotion, suspension, and deletion.
- Raw-body \`HMAC-SHA256\` webhook signature verification + 300s replay window + \`ReplayGuard\`.
- Mandatory binary magic-byte file upload verification + LGPD email masking in logs.
`;
}

export function renderPublicNotFoundHtml(pathname: string): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>404 — Página não encontrada | Kore Base</title>
    <meta name="robots" content="noindex, nofollow" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <style>
      body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;padding:24px}
      .card{max-width:440px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px}
      h1{margin:0 0 8px;font-size:1.35rem}
      p{margin:0 0 20px;color:#475569;font-size:0.92rem;line-height:1.55}
      code{font-family:ui-monospace,monospace;background:#f1f5f9;padding:2px 6px;border-radius:4px}
      a{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;font-size:0.85rem;font-weight:500}
    </style>
  </head>
  <body>
    <main class="card">
      <h1>404 — Página não encontrada</h1>
      <p>O endereço solicitado <code>${escapeHtml(pathname.slice(0, 120))}</code> não existe neste site.</p>
      <a href="/">Voltar para a página inicial</a>
    </main>
  </body>
</html>`;
}
