import * as dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolves the monorepo root (the directory containing `packages/` and `apps/`) so `.env` and `.data/`
 * behave identically whether the server is started from the repository root or from `apps/api`.
 */
function findMonorepoRoot(startDir = process.cwd()): string {
  let current = path.resolve(startDir);
  for (let i = 0; i < 5; i++) {
    if (
      fs.existsSync(path.join(current, 'packages', 'shared')) &&
      fs.existsSync(path.join(current, 'apps', 'api'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir);
}

export const MONOREPO_ROOT = findMonorepoRoot();

dotenv.config({ path: path.join(MONOREPO_ROOT, '.env') });
dotenv.config();

function parseBoolean(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined || val === '') return fallback;
  return val.toLowerCase() === 'true' || val === '1';
}

function parseNumber(val: string | undefined, fallback: number): number {
  if (val === undefined || val === '') return fallback;
  const parsed = Number(val);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseList(val: string | undefined): string[] {
  if (!val) return [];
  return val
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function parseTrustProxy(val: string | undefined): boolean | number | string {
  if (val === undefined || val === '' || val === 'false' || val === '0') return false;
  if (val === 'true') return true;
  const asNumber = Number(val);
  if (Number.isInteger(asNumber) && asNumber > 0) return asNumber;
  return val;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';

const INSECURE_SECRET_MARKERS = [
  'replace',
  'changeme',
  'change-me',
  'example',
  'default',
  'secret_here',
];

function requireSecret(name: string, minLength = 32): string {
  const value = process.env[name];
  const lower = (value || '').toLowerCase();
  const isPlaceholder = INSECURE_SECRET_MARKERS.some((marker) => lower.includes(marker));

  if (value && value.length >= minLength && !isPlaceholder) {
    return value;
  }

  if (IS_PRODUCTION) {
    throw new Error(
      `[env] ${name} must be set to a random value with at least ${minLength} characters in production. ` +
        `Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
    );
  }

  console.warn(
    `[env] ${name} is missing or insecure. Using an ephemeral random secret for this development session.`
  );
  return crypto.randomBytes(48).toString('base64url');
}

const PORT = parseNumber(process.env.API_PORT || process.env.PORT, IS_PRODUCTION ? 3000 : 3001);
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const ADMIN_URL = (process.env.ADMIN_URL || 'http://localhost:3000').replace(/\/+$/, '');
const PUBLIC_WEB_URL = (process.env.PUBLIC_WEB_URL || 'http://localhost:4000').replace(/\/+$/, '');

export const env = {
  NODE_ENV,
  IS_PRODUCTION,
  MONOREPO_ROOT,
  DATA_DIR: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(MONOREPO_ROOT, '.data'),
  ADMIN_DIST_DIR: process.env.ADMIN_DIST_DIR
    ? path.resolve(process.env.ADMIN_DIST_DIR)
    : path.join(MONOREPO_ROOT, 'apps', 'admin', 'dist'),
  PORT,
  APP_URL,
  ADMIN_URL,
  PUBLIC_WEB_URL,
  /**
   * Unified mode (`true`, default): in production, `apps/api` also serves the compiled `apps/admin/dist`
   * SPA on the same origin (`admin.domain.com`) to avoid CORS preflights.
   * Set to `false` when deploying `apps/api` as a pure headless API (`api.domain.com`).
   */
  SERVE_ADMIN_STATIC: parseBoolean(process.env.SERVE_ADMIN_STATIC, true),
  REVALIDATE_WEBHOOK_URL: (
    process.env.REVALIDATE_WEBHOOK_URL || `${PUBLIC_WEB_URL}/webhooks/revalidate`
  ).trim(),
  DEFAULT_LOCALE: (process.env.DEFAULT_LOCALE || 'pt-BR') as 'pt-BR' | 'es' | 'en',
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),
  ALLOWED_ORIGINS: Array.from(
    new Set([APP_URL, ADMIN_URL, PUBLIC_WEB_URL, ...parseList(process.env.ALLOWED_ORIGINS)])
  ),

  // Security & Auth
  JWT_SECRET: requireSecret('JWT_SECRET'),
  JWT_EXPIRES_IN_SECONDS: parseNumber(process.env.JWT_EXPIRES_IN_SECONDS, 8 * 3600),
  REFRESH_TOKEN_EXPIRES_DAYS: parseNumber(process.env.REFRESH_TOKEN_EXPIRES_DAYS, 30),
  WEBHOOK_SECRET: requireSecret('WEBHOOK_SECRET'),
  RATE_LIMIT_WINDOW_MS: parseNumber(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  RATE_LIMIT_MAX_REQUESTS: parseNumber(process.env.RATE_LIMIT_MAX_REQUESTS, 120),
  AUTH_RATE_LIMIT_MAX_REQUESTS: parseNumber(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 20),
  AUTH_IDENTITY_WINDOW_MS: parseNumber(process.env.AUTH_IDENTITY_WINDOW_MS, 15 * 60000),
  AUTH_IDENTITY_MAX_ATTEMPTS: parseNumber(process.env.AUTH_IDENTITY_MAX_ATTEMPTS, 10),
  PASSWORD_MIN_LENGTH: Math.max(8, parseNumber(process.env.PASSWORD_MIN_LENGTH, 10)),
  MAX_UPLOAD_SIZE_BYTES: parseNumber(process.env.MAX_UPLOAD_SIZE_BYTES, 5 * 1024 * 1024),
  AUTH_DEV_TOKEN_PREVIEW: !IS_PRODUCTION && parseBoolean(process.env.AUTH_DEV_TOKEN_PREVIEW, true),

  // OAuth 2.0 + PKCE (Google & GitHub)
  GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  GOOGLE_CLIENT_SECRET: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  GOOGLE_REDIRECT_URI: (
    process.env.GOOGLE_REDIRECT_URI || `${ADMIN_URL}/api/auth/oauth/google/callback`
  ).trim(),
  GITHUB_CLIENT_ID: (process.env.GITHUB_CLIENT_ID || '').trim(),
  GITHUB_CLIENT_SECRET: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
  GITHUB_REDIRECT_URI: (
    process.env.GITHUB_REDIRECT_URI || `${ADMIN_URL}/api/auth/oauth/github/callback`
  ).trim(),
  OAUTH_DEV_SANDBOX: !IS_PRODUCTION && parseBoolean(process.env.OAUTH_DEV_SANDBOX, true),

  // Object Storage (Cloudflare R2 / AWS S3 / MinIO / Local Fallback)
  STORAGE_DRIVER: (process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local') as 'local' | 's3',
  UPLOADS_DIR: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(
        process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(MONOREPO_ROOT, '.data'),
        'uploads'
      ),
  S3_ENDPOINT: (process.env.S3_ENDPOINT || '').trim().replace(/\/+$/, ''),
  S3_REGION: (process.env.S3_REGION || 'auto').trim(),
  S3_BUCKET: (process.env.S3_BUCKET || 'kore-base-assets').trim(),
  S3_ACCESS_KEY_ID: (process.env.S3_ACCESS_KEY_ID || '').trim(),
  S3_SECRET_ACCESS_KEY: (process.env.S3_SECRET_ACCESS_KEY || '').trim(),
  S3_PUBLIC_BASE_URL: (process.env.S3_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, ''),

  // Seed & bootstrap
  SEED_DEMO_DATA: !IS_PRODUCTION && parseBoolean(process.env.SEED_DEMO_DATA, true),
  ADMIN_BOOTSTRAP_NAME: process.env.ADMIN_BOOTSTRAP_NAME || 'Administrator',
  ADMIN_BOOTSTRAP_EMAIL: (process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase(),
  ADMIN_BOOTSTRAP_PASSWORD: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
  AUDIT_LOG_MAX_ENTRIES: parseNumber(process.env.AUDIT_LOG_MAX_ENTRIES, 5000),

  // SEO / GEO
  AI_CRAWLERS_POLICY: (process.env.AI_CRAWLERS_POLICY === 'block' ? 'block' : 'allow') as
    | 'allow'
    | 'block',

  // PostgreSQL Standard Configuration
  POSTGRES_ENABLED: parseBoolean(process.env.POSTGRES_ENABLED, false),
  DATABASE_URL: (process.env.DATABASE_URL || '').trim(),
  POSTGRES_HOST: process.env.POSTGRES_HOST || 'localhost',
  POSTGRES_PORT: parseNumber(process.env.POSTGRES_PORT, 5432),
  POSTGRES_USER: process.env.POSTGRES_USER || 'postgres',
  POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD || '',
  POSTGRES_DB: process.env.POSTGRES_DB || 'kore_base',
  POSTGRES_SSL: parseBoolean(process.env.POSTGRES_SSL, false),
  POSTGRES_POOL_MAX: parseNumber(process.env.POSTGRES_POOL_MAX, 10),

  // Optional Redis + BullMQ Configuration
  REDIS_ENABLED: parseBoolean(process.env.REDIS_ENABLED, false),
  BULLMQ_ENABLED: parseBoolean(process.env.BULLMQ_ENABLED, false),
  REDIS_HOST: process.env.REDIS_HOST || '127.0.0.1',
  REDIS_PORT: parseNumber(process.env.REDIS_PORT, 6379),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || '',
  REDIS_DB: parseNumber(process.env.REDIS_DB, 0),
  BULLMQ_PREFIX: process.env.BULLMQ_PREFIX || 'kore_queue',
  BULLMQ_CONCURRENCY: parseNumber(process.env.BULLMQ_CONCURRENCY, 5),

  // Multi-LLM Providers
  LLM_TIMEOUT_MS: parseNumber(process.env.LLM_TIMEOUT_MS, 20000),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_DEFAULT_MODEL: process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.8-flash',
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || '',
  OPENROUTER_BASE_URL: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
  OPENROUTER_DEFAULT_MODEL:
    process.env.OPENROUTER_DEFAULT_MODEL || 'meta-llama/llama-3.3-70b-instruct',
  LLAMA_API_BASE_URL: process.env.LLAMA_API_BASE_URL || 'https://api.groq.com/openai/v1',
  LLAMA_API_KEY: process.env.LLAMA_API_KEY || '',
  LLAMA_DEFAULT_MODEL: process.env.LLAMA_DEFAULT_MODEL || 'llama-3.3-70b-versatile',

  // SMTP & Resend Mail Configuration
  MAIL_TIMEOUT_MS: parseNumber(process.env.MAIL_TIMEOUT_MS, 10000),
  MAIL_PROVIDER: (process.env.MAIL_PROVIDER === 'smtp' ? 'smtp' : 'resend') as 'resend' | 'smtp',
  MAIL_FROM: process.env.MAIL_FROM || 'no-reply@kore.dev',
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.mailgun.org',
  SMTP_PORT: parseNumber(process.env.SMTP_PORT, 587),
  SMTP_SECURE: parseBoolean(process.env.SMTP_SECURE, false),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
};
