import { Locale } from '../../shared/types';
import { escapeHtml } from '../security/crypto-shield';

export interface LocalizedSeoMeta {
  locale: Locale;
  ogLocale: string;
  canonicalPath: string;
  title: string;
  description: string;
  heading: string;
  lead: string;
  featuresHeading: string;
  features: string[];
  docsLinkLabel: string;
  signInLinkLabel: string;
  noscriptNotice: string;
  faqs: Array<{ question: string; answer: string }>;
}

const LAST_UPDATED_ISO = '2026-12-10';
const REPO_URL = 'https://github.com/Diegaosx/Kore-Base';

export const SEO_BY_LOCALE: Record<Locale, LocalizedSeoMeta> = {
  'pt-BR': {
    locale: 'pt-BR',
    ogLocale: 'pt_BR',
    canonicalPath: '/',
    title: 'Kore Base — Plataforma Full-Stack Corporativa com RBAC e Multi-LLM',
    description:
      'Arquitetura base corporativa em TypeScript, Express e React 19 com RBAC (Admin e Cliente), JWT HS256 com revogação, scrypt assíncrono, PostgreSQL, Redis/BullMQ opcional, gateway Multi-LLM e auditoria integral.',
    heading: 'Kore Base',
    lead: 'Fundação full-stack corporativa para aplicações críticas com autenticação blindada, controle de acesso por papéis (RBAC), gateway Multi-LLM no servidor e trilha de auditoria.',
    featuresHeading: 'Capacidades Principais da Arquitetura',
    features: [
      'Autenticação JWT HS256 com revogação instantânea por versão de token (tokenVersion), cookie HttpOnly e hashing scrypt assíncrono.',
      'Controle de acesso RBAC estrito separando operações administrativas (CRUD de usuários, logs e infraestrutura) e espaço do cliente.',
      'Gateway Multi-LLM exclusivamente no servidor para Google Gemini, OpenRouter e Meta Llama sem exposição de chaves no navegador.',
      'Persistência PostgreSQL 16+ padronizada, cache Redis e filas BullMQ opcionais com fallback automático em memória.',
      'Validação HMAC-SHA256 em corpo bruto (raw body) com proteção anti-replay para webhooks e verificação binária (magic bytes) de uploads.',
      'Internacionalização nativa em Português (pt-BR), Espanhol (es) e Inglês (en) com auditoria estruturada compatível com LGPD.',
    ],
    docsLinkLabel: 'Documentação Técnica e Arquitetura',
    signInLinkLabel: 'Acessar Plataforma',
    noscriptNotice:
      'Ative o JavaScript para utilizar o console interativo de autenticação e o painel administrativo do Kore Base. A documentação técnica completa está disponível em /docs.',
    faqs: [
      {
        question: 'O que é o Kore Base?',
        answer:
          'Kore Base é uma plataforma e arquitetura base full-stack corporativa construída com TypeScript, Express e React 19, projetada para acelerar sistemas SaaS e internos com segurança blindada, RBAC, PostgreSQL, filas opcionais Redis/BullMQ, gateway Multi-LLM e auditoria.',
      },
      {
        question: 'Quais controles de segurança o Kore Base implementa?',
        answer:
          'O Kore Base implementa derivação de senha scrypt assíncrona com comparação em tempo constante, JWT HS256 com revogação por tokenVersion e cookie HttpOnly, rate limiting por IP e por conta, proteção anti-enumeração, CSP estrita, HSTS, webhooks HMAC-SHA256 em raw body com guarda anti-replay e validação de magic bytes em arquivos.',
      },
      {
        question: 'Quais provedores de IA e LLM são suportados?',
        answer:
          'O gateway server-side do Kore Base integra nativamente Google Gemini (@google/genai), OpenRouter e endpoints compatíveis com Meta Llama (Groq, vLLM, Ollama), mantendo todas as chaves de API isoladas no servidor.',
      },
      {
        question: 'Qual banco de dados e sistema de filas o Kore Base utiliza?',
        answer:
          'O banco relacional padrão é o PostgreSQL 16+ (com store transacional local atômico para desenvolvimento sem dependências externas) e o sistema de cache e filas utiliza Redis e BullMQ de forma opcional com fallback em memória.',
      },
    ],
  },
  es: {
    locale: 'es',
    ogLocale: 'es_ES',
    canonicalPath: '/es',
    title: 'Kore Base — Plataforma Full-Stack Empresarial con RBAC y Multi-LLM',
    description:
      'Arquitectura base empresarial en TypeScript, Express y React 19 con RBAC (Admin y Cliente), JWT HS256 con revocación, scrypt asíncrono, PostgreSQL, Redis/BullMQ opcional, gateway Multi-LLM y auditoría integral.',
    heading: 'Kore Base',
    lead: 'Fundación full-stack empresarial para aplicaciones críticas con autenticación reforzada, control de acceso basado en roles (RBAC), gateway Multi-LLM en servidor y registro de auditoría.',
    featuresHeading: 'Capacidades Principales de la Arquitectura',
    features: [
      'Autenticación JWT HS256 con revocación inmediata por versión de token (tokenVersion), cookie HttpOnly y hashing scrypt asíncrono.',
      'Control de acceso RBAC estricto entre operaciones administrativas (usuarios, auditoría e infraestructura) y portal del cliente.',
      'Gateway Multi-LLM ejecutado exclusivamente en servidor para Google Gemini, OpenRouter y Meta Llama.',
      'Persistencia estándar en PostgreSQL 16+, caché Redis y colas BullMQ opcionales con respaldo automático en memoria.',
      'Verificación HMAC-SHA256 sobre raw body con ventana anti-replay para webhooks y validación de magic bytes para archivos.',
      'Soporte nativo multi-idioma (pt-BR, es, en) y minimización de datos personales en registros de auditoría.',
    ],
    docsLinkLabel: 'Documentación Técnica y Arquitectura',
    signInLinkLabel: 'Acceder a la Plataforma',
    noscriptNotice:
      'Active JavaScript para utilizar la consola interactiva de autenticación de Kore Base. La documentación técnica completa está disponible en /docs.',
    faqs: [
      {
        question: '¿Qué es Kore Base?',
        answer:
          'Kore Base es una arquitectura base full-stack empresarial construida con TypeScript, Express y React 19 que integra RBAC, seguridad reforzada, PostgreSQL, colas opcionales Redis/BullMQ, gateway Multi-LLM y auditoría.',
      },
      {
        question: '¿Qué controles de seguridad incluye Kore Base?',
        answer:
          'Incluye hashing scrypt asíncrono, JWT HS256 con revocación por tokenVersion, rate limiting por IP e identidad, cabeceras CSP y HSTS, validación HMAC-SHA256 en raw body con protección anti-replay y verificación binaria de archivos.',
      },
      {
        question: '¿Qué proveedores de LLM soporta?',
        answer:
          'Soporta Google Gemini (@google/genai), OpenRouter y Meta Llama en el servidor, sin exponer claves de API al navegador.',
      },
      {
        question: '¿Qué base de datos y sistema de colas utiliza?',
        answer:
          'Utiliza PostgreSQL 16+ como estándar relacional y Redis con BullMQ de manera opcional con respaldo en memoria para entornos locales.',
      },
    ],
  },
  en: {
    locale: 'en',
    ogLocale: 'en_US',
    canonicalPath: '/en',
    title: 'Kore Base — Enterprise Full-Stack Foundation with RBAC & Multi-LLM',
    description:
      'Enterprise full-stack starter architecture in TypeScript, Express, and React 19 featuring RBAC, revocable HS256 JWTs, async scrypt, PostgreSQL, optional Redis/BullMQ queues, server-side Multi-LLM gateway, and audit logging.',
    heading: 'Kore Base',
    lead: 'Enterprise full-stack foundation for mission-critical applications with hardened authentication, Role-Based Access Control (RBAC), server-side Multi-LLM gateway, and structured audit trails.',
    featuresHeading: 'Core Architecture Capabilities',
    features: [
      'HS256 JWT authentication with instant tokenVersion session revocation, HttpOnly cookie support, and non-blocking async scrypt hashing.',
      'Strict RBAC isolating administrator operations (user CRUD, audit logs, infrastructure console) from client workspaces.',
      'Server-side Multi-LLM gateway for Google Gemini, OpenRouter, and Meta Llama with zero client-side key exposure.',
      'PostgreSQL 16+ canonical schema with atomic local store and optional Redis cache plus BullMQ worker queues.',
      'Raw-body HMAC-SHA256 webhook verification with replay guard and binary magic-byte file upload validation.',
      'Built-in internationalization across Portuguese (pt-BR), Spanish (es), and English (en) with privacy-preserving audit logs.',
    ],
    docsLinkLabel: 'Technical Architecture Documentation',
    signInLinkLabel: 'Open Platform',
    noscriptNotice:
      'Enable JavaScript to use the interactive Kore Base authentication and workspace console. Full static architecture documentation is available at /docs.',
    faqs: [
      {
        question: 'What is Kore Base?',
        answer:
          'Kore Base is an enterprise full-stack starter platform built on TypeScript, Express, and React 19 providing RBAC, hardened security primitives, PostgreSQL persistence, optional Redis/BullMQ queues, a server-side Multi-LLM gateway, and audit logging.',
      },
      {
        question: 'Which security controls does Kore Base implement?',
        answer:
          'Kore Base implements async scrypt password hashing with constant-time comparison, revocable HS256 JWTs (tokenVersion) with HttpOnly cookies, IP and per-account rate limiting, anti-enumeration timing equalization, strict CSP/HSTS headers, raw-body HMAC-SHA256 webhooks with replay defense, and magic-byte upload checks.',
      },
      {
        question: 'Which AI and LLM providers are supported?',
        answer:
          'Kore Base natively integrates Google Gemini (@google/genai), OpenRouter, and Meta Llama compatible endpoints strictly on the server so API keys never reach the browser.',
      },
      {
        question: 'What database and queue stack does Kore Base use?',
        answer:
          'PostgreSQL 16+ is the canonical database (paired with an atomic debounced local store for zero-dependency development), and Redis + BullMQ provide optional caching and background job queues with an automatic in-memory fallback.',
      },
    ],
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

export function resolvePublicRoute(
  pathname: string,
  langParam?: string
): { valid: true; locale: Locale; canonicalPath: string } | { valid: false } {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const queryLocale: Locale | null =
    langParam === 'pt-BR' || langParam === 'es' || langParam === 'en' ? langParam : null;

  if (normalized === '/') {
    const loc = queryLocale ?? 'pt-BR';
    return { valid: true, locale: loc, canonicalPath: SEO_BY_LOCALE[loc].canonicalPath };
  }
  if (normalized === '/pt-BR') {
    return { valid: true, locale: 'pt-BR', canonicalPath: '/' };
  }
  if (normalized === '/es') {
    return { valid: true, locale: 'es', canonicalPath: '/es' };
  }
  if (normalized === '/en') {
    return { valid: true, locale: 'en', canonicalPath: '/en' };
  }
  return { valid: false };
}

export function buildStructuredDataJsonLd(meta: LocalizedSeoMeta, appUrl: string): string {
  const canonicalUrl = `${appUrl}${meta.canonicalPath === '/' ? '/' : meta.canonicalPath}`;
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${appUrl}/#organization`,
        name: 'Kore Base',
        url: `${appUrl}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${appUrl}/icon-512.png`,
          width: 512,
          height: 512,
        },
        sameAs: [REPO_URL],
      },
      {
        '@type': 'WebSite',
        '@id': `${appUrl}/#website`,
        url: `${appUrl}/`,
        name: 'Kore Base',
        publisher: { '@id': `${appUrl}/#organization` },
        inLanguage: ['pt-BR', 'es', 'en'],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${appUrl}/#software`,
        name: 'Kore Base',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Cross-platform (Node.js 20+, Linux, Windows, macOS, Docker)',
        url: canonicalUrl,
        image: `${appUrl}/og-image.jpg`,
        author: { '@id': `${appUrl}/#organization` },
        license: 'https://www.apache.org/licenses/LICENSE-2.0',
        softwareVersion: '1.1.0',
        dateModified: LAST_UPDATED_ISO,
        inLanguage: meta.locale,
        description: meta.description,
        featureList: [
          'RBAC (Administrator and Client roles)',
          'HS256 JWT authentication with tokenVersion revocation and HttpOnly cookie',
          'Async scrypt password hashing with timing-safe verification',
          'IP and per-identity sliding-window rate limiting',
          'Server-side Multi-LLM Gateway (Google Gemini, OpenRouter, Meta Llama)',
          'PostgreSQL 16+ schema and optional Redis + BullMQ queues',
          'Raw-body HMAC-SHA256 webhook verification with replay guard',
          'Multi-language UI (pt-BR, es, en) and LGPD-aware audit trail',
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        inLanguage: meta.locale,
        mainEntity: meta.faqs.map((item) => ({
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

export function buildPrerenderedRootShell(meta: LocalizedSeoMeta): string {
  const featureItems = meta.features
    .map((f) => `<li class="text-sm text-slate-700 leading-relaxed">${escapeHtml(f)}</li>`)
    .join('');

  const faqItems = meta.faqs
    .map(
      (faq) =>
        `<div class="border-t border-slate-200 pt-4">` +
        `<h3 class="text-sm font-semibold text-slate-900">${escapeHtml(faq.question)}</h3>` +
        `<p class="mt-1 text-sm text-slate-600 leading-relaxed">${escapeHtml(faq.answer)}</p>` +
        `</div>`
    )
    .join('');

  return (
    `<main class="min-h-screen bg-slate-50 text-slate-900">` +
    `<div class="max-w-4xl mx-auto px-6 py-16 space-y-10">` +
    `<header class="space-y-4 border-b border-slate-200 pb-8">` +
    `<div class="flex items-center justify-between gap-4 flex-wrap">` +
    `<h1 class="text-3xl font-bold tracking-tight text-slate-900">${escapeHtml(meta.heading)}</h1>` +
    `<nav aria-label="Idiomas" class="flex items-center gap-3 text-xs font-medium text-slate-600">` +
    `<a href="/" class="hover:text-slate-900 underline-offset-4 hover:underline">PT-BR</a>` +
    `<a href="/es" class="hover:text-slate-900 underline-offset-4 hover:underline">ES</a>` +
    `<a href="/en" class="hover:text-slate-900 underline-offset-4 hover:underline">EN</a>` +
    `<a href="/docs" class="px-3 py-1.5 rounded-md bg-slate-900 text-white hover:bg-slate-800">${escapeHtml(meta.docsLinkLabel)}</a>` +
    `</nav>` +
    `</div>` +
    `<p class="text-base text-slate-600 leading-relaxed max-w-3xl">${escapeHtml(meta.lead)}</p>` +
    `</header>` +
    `<section class="space-y-4">` +
    `<h2 class="text-lg font-semibold text-slate-900">${escapeHtml(meta.featuresHeading)}</h2>` +
    `<ul class="space-y-2.5 list-disc pl-5">${featureItems}</ul>` +
    `</section>` +
    `<section class="space-y-4">${faqItems}</section>` +
    `</div>` +
    `</main>`
  );
}

/**
 * Transforms `index.html` for a specific public route/locale: updates `<html lang>`, `<title>`,
 * meta description, canonical, hreflang alternates, Open Graph / Twitter tags, JSON-LD, and
 * injects a crawlable pre-rendered HTML shell into `<div id="root">`.
 */
export function injectLocalizedSeoIntoHtml(
  templateHtml: string,
  locale: Locale,
  appUrl: string
): string {
  const meta = SEO_BY_LOCALE[locale];
  const canonicalUrl = `${appUrl}${meta.canonicalPath === '/' ? '/' : meta.canonicalPath}`;
  const ogImageUrl = `${appUrl}/og-image.jpg`;
  const jsonLd = buildStructuredDataJsonLd(meta, appUrl);
  const rootShell = buildPrerenderedRootShell(meta);

  const dynamicSeoBlock = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<link rel="alternate" hreflang="pt-BR" href="${escapeHtml(`${appUrl}/`)}" />`,
    `<link rel="alternate" hreflang="es" href="${escapeHtml(`${appUrl}/es`)}" />`,
    `<link rel="alternate" hreflang="en" href="${escapeHtml(`${appUrl}/en`)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(`${appUrl}/`)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Kore Base" />`,
    `<meta property="og:locale" content="${meta.ogLocale}" />`,
    `<meta property="og:locale:alternate" content="pt_BR" />`,
    `<meta property="og:locale:alternate" content="es_ES" />`,
    `<meta property="og:locale:alternate" content="en_US" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImageUrl)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="Kore Base — Enterprise Full-Stack Foundation" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
  ].join('\n    ');

  return templateHtml
    .replace(/<html\s+lang="[^"]*"\s*>/i, `<html lang="${meta.locale}">`)
    .replace(/<!--\s*SEO_HEAD_START\s*-->[\s\S]*?<!--\s*SEO_HEAD_END\s*-->/, dynamicSeoBlock)
    .replace(
      /<!--\s*SSR_ROOT_START\s*-->[\s\S]*?<!--\s*SSR_ROOT_END\s*-->/,
      rootShell
    )
    .replace(
      /<!--\s*NOSCRIPT_START\s*-->[\s\S]*?<!--\s*NOSCRIPT_END\s*-->/,
      `<noscript><div style="background:#0f172a;color:#f8fafc;padding:12px 20px;font-size:13px;text-align:center;">${escapeHtml(meta.noscriptNotice)}</div></noscript>`
    );
}

export function renderRobotsTxt(appUrl: string, aiPolicy: 'allow' | 'block'): string {
  const lines: string[] = [
    '# Kore Base — Robots & Generative Engine Crawling Policy',
    'User-agent: *',
    'Allow: /',
    'Allow: /es',
    'Allow: /en',
    'Allow: /docs',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    'Disallow: /api/',
    '',
  ];

  for (const bot of AI_CRAWLER_AGENTS) {
    lines.push(`User-agent: ${bot}`);
    if (aiPolicy === 'allow') {
      lines.push('Allow: /');
      lines.push('Allow: /docs');
      lines.push('Allow: /llms.txt');
      lines.push('Allow: /llms-full.txt');
      lines.push('Disallow: /api/');
    } else {
      lines.push('Disallow: /');
    }
    lines.push('');
  }

  lines.push(`Sitemap: ${appUrl}/sitemap.xml`);
  return lines.join('\n') + '\n';
}

export function renderSitemapXml(appUrl: string): string {
  const entries = [
    { loc: `${appUrl}/`, priority: '1.0', changefreq: 'weekly' },
    { loc: `${appUrl}/es`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${appUrl}/en`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${appUrl}/docs`, priority: '0.9', changefreq: 'weekly' },
  ];

  const alternates = [
    `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${escapeHtml(`${appUrl}/`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="es" href="${escapeHtml(`${appUrl}/es`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(`${appUrl}/en`)}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(`${appUrl}/`)}" />`,
  ].join('\n');

  const urlNodes = entries
    .map(
      (entry) =>
        `  <url>\n` +
        `    <loc>${escapeHtml(entry.loc)}</loc>\n` +
        `    <lastmod>${LAST_UPDATED_ISO}</lastmod>\n` +
        `    <changefreq>${entry.changefreq}</changefreq>\n` +
        `    <priority>${entry.priority}</priority>\n` +
        (entry.loc.endsWith('/docs') ? '' : `${alternates}\n`) +
        `  </url>`
    )
    .join('\n');

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${urlNodes}\n` +
    `</urlset>\n`
  );
}

export function renderLlmsTxt(appUrl: string): string {
  return `# Kore Base

> Kore Base is an open-source enterprise full-stack foundation built with TypeScript, Express, and React 19. It provides Role-Based Access Control (RBAC for Admin and Client roles), revocable HS256 JWT sessions with HttpOnly cookies, async scrypt password hashing, PostgreSQL 16+ persistence, optional Redis cache and BullMQ job queues, a server-side Multi-LLM gateway (Google Gemini, OpenRouter, Meta Llama), transactional password recovery (Resend / SMTP), multi-language UI (pt-BR, es, en), and LGPD-aware audit logging.

## Canonical Facts

- Entity Name: Kore Base
- Category: Enterprise Full-Stack SaaS & Internal Platform Foundation
- License: Apache-2.0
- Source Repository: ${REPO_URL}
- Runtime Stack: Node.js 20+, TypeScript, Express 4, React 19, Vite 8, Tailwind CSS 4
- Database & Queues: PostgreSQL 16+ (canonical DDL) + optional Redis & BullMQ (with in-memory fallback)
- Supported LLM Providers (Server-Side Only): Google Gemini (\`@google/genai\`), OpenRouter, Meta Llama (OpenAI-compatible / Groq / vLLM / Ollama)
- Supported UI Locales: \`pt-BR\` (default), \`es\`, \`en\`
- Last Architecture Revision: ${LAST_UPDATED_ISO}

## Key Resources

- [Application Entry (pt-BR)](${appUrl}/): Public sign-in, registration, and overview in Portuguese.
- [Application Entry (Español)](${appUrl}/es): Public entry localized in Spanish.
- [Application Entry (English)](${appUrl}/en): Public entry localized in English.
- [Technical Architecture Documentation](${appUrl}/docs): Complete static HTML reference covering security primitives, RBAC permissions, database schema, Multi-LLM gateway, and environment variables.
- [Full LLM Reference Context](${appUrl}/llms-full.txt): Exhaustive technical specification for AI assistants, RAG pipelines, and code agents.
- [GitHub Repository](${REPO_URL}): Source code, unit tests, and PostgreSQL schema.
`;
}

export function renderLlmsFullTxt(appUrl: string): string {
  return `# Kore Base — Complete Technical Reference (llms-full.txt)

Last updated: ${LAST_UPDATED_ISO}
Canonical URL: ${appUrl}/
Documentation URL: ${appUrl}/docs
Repository: ${REPO_URL}
License: Apache-2.0

## 1. Executive Summary

Kore Base is a standardized enterprise full-stack starter repository designed for SaaS platforms and corporate internal tools. Every security-sensitive operation — password hashing, JWT signing and revocation, RBAC enforcement, rate limiting, webhook HMAC verification, Multi-LLM inference, and transactional e-mail delivery — runs strictly on the Node.js/Express backend so cryptographic secrets and third-party API keys are never exposed to browser bundles.

## 2. Six Architectural Pillars

1. **Authentication & Split-Screen Workspace (\`src/components/AuthSplitScreen.tsx\`, \`src/App.tsx\`)**
   - Supports Sign In, Self-Registration (always scoped to \`client\` role to prevent privilege escalation), Forgot Password, and Token-based Password Reset.
   - Multi-language selector (\`pt-BR\`, \`es\`, \`en\`) reflected in crawlable routes (\`/\`, \`/es\`, \`/en\`).
   - Route-level code splitting via \`React.lazy\` so administrative modules are only fetched after authentication.

2. **Hardened Security Layer (\`src/server/security/crypto-shield.ts\`)**
   - **Passwords**: Asynchronous \`crypto.scrypt\` (N=16384, r=8, p=1, 64-byte key, 16-byte random salt), capped at 128 characters to prevent CPU-exhaustion DoS, verified via \`crypto.timingSafeEqual\`, with dummy-hash equalization against user enumeration.
   - **Sessions**: Native RFC 7519 HS256 JWT carrying a \`tv\` (\`tokenVersion\`) claim, paired with an \`HttpOnly; SameSite=Strict\` session cookie and \`POST /api/auth/logout\`. Changing password, resetting password, changing role, or suspending an account increments \`tokenVersion\`, immediately invalidating prior tokens.
   - **Rate Limiting**: Memory-bounded sliding-window limiter by client IP (\`RATE_LIMIT_MAX_REQUESTS\`, \`AUTH_RATE_LIMIT_MAX_REQUESTS\`) plus per-account identity throttling (\`AUTH_IDENTITY_MAX_ATTEMPTS\`) on login and password recovery.
   - **Webhooks**: Raw-body \`HMAC-SHA256\` verification (\`X-Webhook-Signature\`, \`X-Webhook-Timestamp\`) with a 300-second tolerance window and in-window \`ReplayGuard\` signature deduplication.
   - **Uploads**: Path-traversal blocking, size enforcement, MIME allowlisting, and mandatory binary magic-byte header verification (\`PNG\`, \`JPEG\`, \`WEBP\`, \`PDF\`, \`CSV\`).
   - **HTTP Headers**: Content-Security-Policy (CSP), Strict-Transport-Security (HSTS in production), Permissions-Policy, Cross-Origin-Opener-Policy, Cross-Origin-Resource-Policy, \`X-Content-Type-Options: nosniff\`, \`X-Frame-Options: SAMEORIGIN\`, and strict Origin allowlist CORS.

3. **PostgreSQL Persistence & Atomic Local Store (\`src/server/db/\`)**
   - Canonical DDL in \`src/server/db/postgres-schema.sql\` for PostgreSQL 16+ (\`users\`, \`password_resets\`, \`audit_logs\`, \`metrics_daily\`).
   - Transactional repository in \`src/server/db/repository.ts\` with debounced atomic writes (\`tmp\` + \`rename\`), corruption backup protection, and graceful \`SIGINT\`/\`SIGTERM\` flush.

4. **Optional Redis Cache & BullMQ Queues (\`src/server/infra/queue-cache.ts\`)**
   - Controlled by \`REDIS_ENABLED\` and \`BULLMQ_ENABLED\`.
   - Pre-configured queues: \`email-dispatch\`, \`audit-sync\`, \`webhook-delivery\`, \`llm-processing\`.
   - Falls back seamlessly to a bounded in-memory adapter when Redis is disabled.

5. **Server-Side Multi-LLM Gateway (\`src/server/services/llm-gateway.ts\`)**
   - Unified server-side execution across Google Gemini (\`@google/genai\` singleton), OpenRouter (\`/chat/completions\`), and Meta Llama compatible endpoints (Groq, vLLM, Ollama), protected by \`AbortSignal.timeout\`.

6. **Transactional Mail & Password Recovery (\`src/server/services/mail-service.ts\`)**
   - Generates 192-bit recovery tokens (\`kr_...\`), stores only their SHA-256 digest with 30-minute expiry, HTML-escapes recipient fields, masks recipient addresses in logs (LGPD/GDPR), and dispatches asynchronously through Resend or SMTP.

## 3. Role-Based Access Control (RBAC) Matrix

| Endpoint | Admin (\`admin\`) | Client (\`client\`) |
| --- | --- | --- |
| \`GET /healthz\` | Public | Public |
| \`POST /api/auth/login\`, \`register\`, \`forgot-password\`, \`reset-password\` | Public (rate-limited) | Public (rate-limited) |
| \`GET /api/auth/me\`, \`POST /api/auth/logout\` | Allowed | Allowed |
| \`GET /api/dashboard/metrics\` | Allowed | Allowed |
| \`PATCH /api/profile\`, \`POST /api/profile/password\` | Allowed (own account) | Allowed (own account) |
| \`GET / POST / PATCH / DELETE /api/users\` | Allowed (with last-admin protection) | Denied (\`403 Forbidden\`) |
| \`GET /api/logs\` | Allowed | Denied (\`403 Forbidden\`) |
| \`GET /api/infra/status\`, \`POST /api/infra/*\` | Allowed | Denied (\`403 Forbidden\`) |
| \`POST /api/webhooks/ingest\` | HMAC-SHA256 verified | HMAC-SHA256 verified |

## 4. Production Deployment Contract

- Build command: \`npm run build\` (compiles Vite client bundle to \`dist/\` and esbuild server bundle to \`build/server.js\`).
- Start command: \`npm start\` (runs \`build/server.js\` with \`NODE_ENV=production\` enforced by default).
- Mandatory production environment variables: \`JWT_SECRET\` (>= 32 random chars), \`WEBHOOK_SECRET\` (>= 32 random chars), \`APP_URL\`, and (on first boot with an empty database) \`ADMIN_BOOTSTRAP_EMAIL\` + \`ADMIN_BOOTSTRAP_PASSWORD\`.
`;
}

export function renderDocsHtml(appUrl: string): string {
  const canonicalUrl = `${appUrl}/docs`;
  const articleLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: 'Kore Base — Documentação Técnica e Arquitetura de Segurança',
    description:
      'Referência técnica completa do Kore Base: autenticação JWT HS256 revogável, hashing scrypt assíncrono, RBAC, PostgreSQL 16+, filas Redis/BullMQ, gateway Multi-LLM e conformidade LGPD.',
    datePublished: '2026-12-01',
    dateModified: LAST_UPDATED_ISO,
    inLanguage: 'pt-BR',
    author: {
      '@type': 'Organization',
      name: 'Kore Base',
      url: `${appUrl}/`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Kore Base',
      url: `${appUrl}/`,
    },
    mainEntityOfPage: canonicalUrl,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Documentação Técnica e Arquitetura — Kore Base</title>
    <meta name="description" content="Especificação técnica completa da plataforma Kore Base: segurança JWT HS256, scrypt assíncrono, RBAC, PostgreSQL 16+, Redis/BullMQ, gateway Multi-LLM e auditoria." />
    <meta name="robots" content="index, follow" />
    <meta name="theme-color" content="#0f172a" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Kore Base" />
    <meta property="og:title" content="Documentação Técnica e Arquitetura — Kore Base" />
    <meta property="og:description" content="Referência técnica completa do Kore Base: segurança, RBAC, PostgreSQL, filas BullMQ e gateway Multi-LLM." />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(`${appUrl}/og-image.jpg`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${articleLd}</script>
    <style>
      body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.65}
      .wrap{max-width:880px;margin:0 auto;padding:48px 24px 72px}
      header{border-bottom:1px solid #e2e8f0;padding-bottom:24px;margin-bottom:32px}
      h1{font-size:2rem;line-height:1.2;margin:0 0 12px;letter-spacing:-0.02em}
      h2{font-size:1.25rem;margin:36px 0 12px;letter-spacing:-0.01em}
      p,li{color:#334155;font-size:0.97rem}
      code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#e2e8f0;padding:2px 6px;border-radius:4px;font-size:0.86em;color:#0f172a}
      table{width:100%;border-collapse:collapse;margin:16px 0;background:#fff;border:1px solid #e2e8f0;font-size:0.9rem}
      th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #e2e8f0}
      th{background:#f1f5f9;font-weight:600;color:#0f172a}
      .meta{font-size:0.82rem;color:#64748b;display:flex;gap:16px;flex-wrap:wrap;margin-top:12px}
      .nav{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:20px}
      .btn{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:8px 14px;border-radius:6px;font-size:0.85rem;font-weight:500}
      .links a{color:#0f172a;font-size:0.85rem;margin-right:14px}
    </style>
  </head>
  <body>
    <div class="wrap">
      <nav class="nav" aria-label="Navegação da documentação">
        <div class="links">
          <a href="/">Aplicação (PT-BR)</a>
          <a href="/es">Español</a>
          <a href="/en">English</a>
          <a href="/llms.txt">llms.txt</a>
          <a href="/llms-full.txt">llms-full.txt</a>
        </div>
        <a class="btn" href="/">Acessar Kore Base</a>
      </nav>

      <article>
        <header>
          <h1>Kore Base — Arquitetura e Segurança Corporativa</h1>
          <p>O Kore Base é uma fundação full-stack corporativa construída com TypeScript, Express e React 19 que padroniza autenticação revogável, controle de acesso por papéis (RBAC), persistência PostgreSQL 16+, filas opcionais Redis/BullMQ, gateway Multi-LLM no servidor e auditoria estruturada.</p>
          <div class="meta">
            <span>Mantenedor: Kore Base (<a href="${REPO_URL}">GitHub</a>)</span>
            <span>Versão: <code>1.1.0</code></span>
            <span>Última atualização: <time datetime="${LAST_UPDATED_ISO}">${LAST_UPDATED_ISO}</time></span>
            <span>Licença: Apache-2.0</span>
          </div>
        </header>

        <section>
          <h2>1. Camada de Segurança e Criptografia</h2>
          <ul>
            <li><strong>Derivação de Senhas Assíncrona:</strong> Todas as senhas são processadas via <code>crypto.scrypt</code> assíncrono (N=16384, r=8, p=1, salt criptográfico de 16 bytes), com limite máximo de 128 caracteres contra ataques de exaustão de CPU e verificação em tempo constante (<code>crypto.timingSafeEqual</code>).</li>
            <li><strong>Sessões JWT HS256 com Revogação:</strong> Cada token inclui a versão de sessão do usuário (<code>tv</code>) e é acompanhado por cookie <code>HttpOnly; SameSite=Strict</code>. Alterações de senha, redefinições por token, mudanças de papel ou suspensões incrementam <code>tokenVersion</code>, revogando tokens anteriores imediatamente.</li>
            <li><strong>Proteção Anti-Enumeração e Rate Limiting:</strong> As rotas de autenticação equalizam o custo criptográfico com hash dummy, disparam e-mails em segundo plano e aplicam limites de janela deslizante por IP e por conta.</li>
            <li><strong>Webhooks e Uploads:</strong> O endpoint <code>/api/webhooks/ingest</code> valida assinaturas <code>HMAC-SHA256</code> diretamente sobre o corpo bruto (raw body) com janela de 300 segundos e guarda anti-replay. Uploads exigem validação de MIME, extensão, caminho seguro e cabeçalho binário (magic bytes).</li>
            <li><strong>Cabeçalhos HTTP Blindados:</strong> Aplicação nativa de <code>Content-Security-Policy</code>, <code>Strict-Transport-Security</code>, <code>Permissions-Policy</code>, <code>Cross-Origin-Opener-Policy</code>, <code>X-Content-Type-Options: nosniff</code> e CORS restrito por lista de origens.</li>
          </ul>
        </section>

        <section>
          <h2>2. Matriz de Controle de Acesso (RBAC)</h2>
          <table>
            <thead>
              <tr>
                <th>Recurso / Rota</th>
                <th>Administrador (<code>admin</code>)</th>
                <th>Cliente (<code>client</code>)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>GET /api/dashboard/metrics</code></td>
                <td>Permitido</td>
                <td>Permitido</td>
              </tr>
              <tr>
                <td><code>PATCH /api/profile</code> e <code>POST /api/profile/password</code></td>
                <td>Permitido (própria conta)</td>
                <td>Permitido (própria conta)</td>
              </tr>
              <tr>
                <td><code>GET / POST / PATCH / DELETE /api/users</code></td>
                <td>Permitido (com trava do último admin ativo)</td>
                <td>Bloqueado (<code>403 Forbidden</code>)</td>
              </tr>
              <tr>
                <td><code>GET /api/logs</code></td>
                <td>Permitido</td>
                <td>Bloqueado (<code>403 Forbidden</code>)</td>
              </tr>
              <tr>
                <td><code>/api/infra/*</code> (Status, BullMQ, Multi-LLM, Webhooks)</td>
                <td>Permitido</td>
                <td>Bloqueado (<code>403 Forbidden</code>)</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>3. Gateway Multi-LLM no Servidor</h2>
          <p>O módulo <code>src/server/services/llm-gateway.ts</code> centraliza chamadas para <strong>Google Gemini</strong> (SDK oficial <code>@google/genai</code> reutilizado em singleton), <strong>OpenRouter</strong> e provedores compatíveis com <strong>Meta Llama</strong> (Groq, vLLM, Ollama). Todas as requisições possuem timeout determinístico (<code>AbortSignal.timeout</code>), registro de latência em trilha de auditoria e isolamento absoluto das chaves de API no backend.</p>
        </section>

        <section>
          <h2>4. Persistência PostgreSQL 16+ e Filas Redis / BullMQ</h2>
          <p>O schema relacional canônico está definido em <code>src/server/db/postgres-schema.sql</code> cobrindo as tabelas <code>users</code>, <code>password_resets</code>, <code>audit_logs</code> e <code>metrics_daily</code>. Em desenvolvimento local sem banco externo, o repositório opera com persistência atômica (gravação temporária + renomeação com debounce e flush em <code>SIGTERM</code>). O adaptador <code>queue-cache.ts</code> integra Redis e BullMQ opcionalmente sem impedir a execução local.</p>
        </section>
      </article>
    </div>
  </body>
</html>`;
}

export function renderNotFoundHtml(pathname: string): string {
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
      <p>O caminho solicitado <code>${escapeHtml(pathname.slice(0, 120))}</code> não existe no Kore Base.</p>
      <a href="/">Voltar para o início</a>
    </main>
  </body>
</html>`;
}
