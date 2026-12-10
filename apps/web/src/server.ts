import * as dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Locale, PublicPlatformStatus } from '@kore-base/shared';
import {
  renderPublicLandingHtml,
  renderPublicDocsHtml,
  renderPublicRobotsTxt,
  renderPublicSitemapXml,
  renderPublicLlmsTxt,
  renderPublicLlmsFullTxt,
  renderPublicNotFoundHtml,
} from './templates/public-pages';

function findMonorepoRoot(startDir = process.cwd()): string {
  let current = path.resolve(startDir);
  for (let i = 0; i < 5; i++) {
    if (
      fs.existsSync(path.join(current, 'packages', 'shared')) &&
      fs.existsSync(path.join(current, 'apps', 'web'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir);
}

const MONOREPO_ROOT = findMonorepoRoot();
dotenv.config({ path: path.join(MONOREPO_ROOT, '.env') });
dotenv.config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';
const WEB_PORT = Number(process.env.WEB_PORT) || 4000;
const PUBLIC_WEB_URL = (process.env.PUBLIC_WEB_URL || `http://localhost:${WEB_PORT}`).replace(
  /\/+$/,
  ''
);
const ADMIN_URL = (process.env.ADMIN_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API_INTERNAL_URL = (
  process.env.API_INTERNAL_URL ||
  process.env.APP_URL ||
  `http://127.0.0.1:${Number(process.env.API_PORT) || (IS_PRODUCTION ? 3000 : 3001)}`
).replace(/\/+$/, '');
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';
const AI_CRAWLERS_POLICY: 'allow' | 'block' =
  process.env.AI_CRAWLERS_POLICY === 'block' ? 'block' : 'allow';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

interface IsrCacheEntry {
  html: string;
  expiresAt: number;
}

const ISR_TTL_MS = 60_000;
const pageCache = new Map<string, IsrCacheEntry>();
const seenRevalidationSignatures = new Map<string, number>();

function verifyRevalidationWebhook(
  rawBody: Buffer,
  signatureHeader: string,
  timestampSec: number
): { valid: boolean; reason?: string } {
  if (!WEBHOOK_SECRET || WEBHOOK_SECRET.length < 16) {
    return { valid: false, reason: 'WEBHOOK_SECRET not configured on web service' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestampSec) || Math.abs(nowSec - timestampSec) > 300) {
    return { valid: false, reason: 'Timestamp outside 300s replay window' };
  }
  const expected =
    'v1=' +
    crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(`${timestampSec}.`)
      .update(rawBody)
      .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signatureHeader || '', 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature' };
  }
  const replayKey = `${timestampSec}:${signatureHeader}`;
  const nowMs = Date.now();
  for (const [k, exp] of seenRevalidationSignatures) {
    if (exp > nowMs) break;
    seenRevalidationSignatures.delete(k);
  }
  if (seenRevalidationSignatures.has(replayKey)) {
    return { valid: false, reason: 'Duplicate webhook replay rejected' };
  }
  seenRevalidationSignatures.set(replayKey, nowMs + 300_000);
  return { valid: true };
}

async function fetchPublicPlatformStatus(): Promise<PublicPlatformStatus | null> {
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/public/status`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicPlatformStatus;
  } catch {
    return null;
  }
}

async function renderCachedPage(
  cacheKey: string,
  builder: () => Promise<string>
): Promise<{ html: string; hit: boolean }> {
  const cached = pageCache.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return { html: cached.html, hit: true };
  }
  const html = await builder();
  pageCache.set(cacheKey, { html, expiresAt: now + ISR_TTL_MS });
  return { html, hit: false };
}

const app = express();
app.disable('x-powered-by');

app.use((_req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (IS_PRODUCTION) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  }
  // Zero client JS required on public pages: script-src 'none' eliminates XSS script execution
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'none'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  next();
});

app.use(compression());

app.get('/healthz', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.json({
    status: 'ok',
    service: '@kore-base/web',
    env: NODE_ENV,
    cachedPages: pageCache.size,
    timestamp: new Date().toISOString(),
  });
});

app.post(
  '/webhooks/revalidate',
  express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      (req as RawBodyRequest).rawBody = Buffer.from(buf);
    },
  }),
  (req: RawBodyRequest, res: Response) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const signature = String(req.headers['x-webhook-signature'] || '');
    const timestampSec = Number(req.headers['x-webhook-timestamp'] || 0);
    const check = verifyRevalidationWebhook(req.rawBody ?? Buffer.alloc(0), signature, timestampSec);
    if (!check.valid) {
      const code = check.reason?.includes('Duplicate') ? 409 : 401;
      res.status(code).json({ error: check.reason });
      return;
    }

    const paths: string[] = Array.isArray(req.body?.paths) ? req.body.paths : [];
    if (paths.length === 0) {
      pageCache.clear();
    } else {
      for (const p of paths) {
        pageCache.delete(String(p));
      }
    }
    res.json({ revalidated: true, remainingCachedPages: pageCache.size });
  }
);

app.get('/robots.txt', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(renderPublicRobotsTxt(PUBLIC_WEB_URL, AI_CRAWLERS_POLICY));
});

app.get('/sitemap.xml', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(renderPublicSitemapXml(PUBLIC_WEB_URL));
});

app.get('/llms.txt', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(renderPublicLlmsTxt(PUBLIC_WEB_URL));
});

app.get('/llms-full.txt', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(renderPublicLlmsFullTxt(PUBLIC_WEB_URL));
});

const thisDir = path.dirname(fileURLToPath(import.meta.url));
const publicStaticDir = fs.existsSync(path.join(thisDir, '../public'))
  ? path.join(thisDir, '../public')
  : path.join(MONOREPO_ROOT, 'apps', 'web', 'public');

app.use(
  express.static(publicStaticDir, {
    index: false,
    maxAge: '1d',
  })
);

// Canonical redirect /pt-BR -> /
app.get('/pt-BR', (_req: Request, res: Response) => {
  res.redirect(301, '/');
});

const LOCALE_ROUTES: Record<string, Locale> = {
  '/': 'pt-BR',
  '/es': 'es',
  '/en': 'en',
};

app.get(['/', '/es', '/en'], async (req: Request, res: Response) => {
  const normalized = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
  const locale = LOCALE_ROUTES[normalized] || 'pt-BR';
  const { html, hit } = await renderCachedPage(normalized, async () => {
    const apiStatus = await fetchPublicPlatformStatus();
    return renderPublicLandingHtml({
      locale,
      publicWebUrl: PUBLIC_WEB_URL,
      adminConsoleUrl: ADMIN_URL,
      apiStatus,
    });
  });
  res.setHeader('X-Cache', hit ? 'HIT' : 'MISS');
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.status(200).type('html').send(html);
});

app.get('/docs', async (_req: Request, res: Response) => {
  const { html, hit } = await renderCachedPage('/docs', async () =>
    renderPublicDocsHtml(PUBLIC_WEB_URL, ADMIN_URL)
  );
  res.setHeader('X-Cache', hit ? 'HIT' : 'MISS');
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.status(200).type('html').send(html);
});

app.use((req: Request, res: Response) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.status(404).type('html').send(renderPublicNotFoundHtml(req.path));
});

app.listen(WEB_PORT, '0.0.0.0', () => {
  console.log(
    JSON.stringify({
      level: 'info',
      service: '@kore-base/web',
      msg: 'Public Web SSR/ISR server listening',
      url: `http://0.0.0.0:${WEB_PORT}`,
      env: NODE_ENV,
      timestamp: new Date().toISOString(),
    })
  );
});
