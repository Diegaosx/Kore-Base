import * as dotenv from 'dotenv';
import crypto from 'node:crypto';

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

/**
 * Express `trust proxy` setting. Accepts a hop count ("1"), a boolean ("true"/"false")
 * or a comma-separated list of trusted subnets ("loopback, 10.0.0.0/8").
 * Defaults to `false` so that `X-Forwarded-For` can never be spoofed by direct clients.
 */
function parseTrustProxy(val: string | undefined): boolean | number | string {
  if (val === undefined || val === '' || val === 'false' || val === '0') return false;
  if (val === 'true') return true;
  const asNumber = Number(val);
  if (Number.isInteger(asNumber) && asNumber > 0) return asNumber;
  return val;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';

const INSECURE_SECRET_MARKERS = ['replace', 'changeme', 'change-me', 'example', 'default', 'secret_here'];

/**
 * Resolves a mandatory cryptographic secret.
 * - Production: fails fast (throws) when missing, shorter than 32 chars or still a placeholder.
 * - Development: falls back to a random per-boot secret (tokens are invalidated on restart).
 */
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

const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');

export const env = {
  NODE_ENV,
  IS_PRODUCTION,
  PORT: parseNumber(process.env.PORT, 3000),
  APP_URL,
  DEFAULT_LOCALE: (process.env.DEFAULT_LOCALE || 'pt-BR') as 'pt-BR' | 'es' | 'en',
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),
  ALLOWED_ORIGINS: Array.from(new Set([APP_URL, ...parseList(process.env.ALLOWED_ORIGINS)])),

  // Security & Auth
  JWT_SECRET: requireSecret('JWT_SECRET'),
  JWT_EXPIRES_IN_SECONDS: parseNumber(process.env.JWT_EXPIRES_IN_SECONDS, 8 * 3600),
  WEBHOOK_SECRET: requireSecret('WEBHOOK_SECRET'),
  RATE_LIMIT_WINDOW_MS: parseNumber(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  RATE_LIMIT_MAX_REQUESTS: parseNumber(process.env.RATE_LIMIT_MAX_REQUESTS, 120),
  AUTH_RATE_LIMIT_MAX_REQUESTS: parseNumber(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 20),
  AUTH_IDENTITY_WINDOW_MS: parseNumber(process.env.AUTH_IDENTITY_WINDOW_MS, 15 * 60000),
  AUTH_IDENTITY_MAX_ATTEMPTS: parseNumber(process.env.AUTH_IDENTITY_MAX_ATTEMPTS, 10),
  PASSWORD_MIN_LENGTH: Math.max(8, parseNumber(process.env.PASSWORD_MIN_LENGTH, 10)),
  MAX_UPLOAD_SIZE_BYTES: parseNumber(process.env.MAX_UPLOAD_SIZE_BYTES, 5 * 1024 * 1024),
  /** Returns the raw password-recovery token in the API response. Never enabled in production. */
  AUTH_DEV_TOKEN_PREVIEW: !IS_PRODUCTION && parseBoolean(process.env.AUTH_DEV_TOKEN_PREVIEW, true),

  // Seed & bootstrap
  /** Demo users (admin@kore.dev / cliente@kore.dev). Never seeded in production. */
  SEED_DEMO_DATA: !IS_PRODUCTION && parseBoolean(process.env.SEED_DEMO_DATA, true),
  ADMIN_BOOTSTRAP_NAME: process.env.ADMIN_BOOTSTRAP_NAME || 'Administrator',
  ADMIN_BOOTSTRAP_EMAIL: (process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase(),
  ADMIN_BOOTSTRAP_PASSWORD: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
  AUDIT_LOG_MAX_ENTRIES: parseNumber(process.env.AUDIT_LOG_MAX_ENTRIES, 5000),

  // SEO / GEO
  /** `allow` (default) lets AI crawlers (GPTBot, ClaudeBot, PerplexityBot...) index public pages; `block` disallows them. */
  AI_CRAWLERS_POLICY: (process.env.AI_CRAWLERS_POLICY === 'block' ? 'block' : 'allow') as
    | 'allow'
    | 'block',

  // PostgreSQL Standard Configuration
  POSTGRES_ENABLED: parseBoolean(process.env.POSTGRES_ENABLED, false),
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
