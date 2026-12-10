import express, { Request, Response, NextFunction, RequestHandler } from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { env } from './config/env';
import {
  signJwt,
  verifyJwt,
  sanitizeInput,
  generateRecoveryToken,
  generatePrefixedToken,
  generateStrongPassword,
  signWebhookPayload,
  verifyWebhookSignature,
  ReplayGuard,
  validateFileUpload,
  canAccessResource,
  RateLimiter,
  verifyPassword,
  verifyAgainstDummyHash,
  validatePasswordPolicy,
  passwordPolicyMessage,
  isValidEmail,
  maskEmail,
  PASSWORD_MAX_LENGTH,
  JwtClaims,
  encryptSecretAtRest,
  decryptSecretAtRest,
  generateTotpSecret,
  buildOtpAuthUri,
  verifyTotpCode,
  generateBackupCodes,
  hashBackupCode,
  signPurposeToken,
  verifyPurposeToken,
  generatePkcePair,
} from './security/crypto-shield';
import { dbRepo, StoredUser } from './db/repository';
import { pgDriver } from './db/pg-driver';
import { queueCacheManager } from './infra/queue-cache';
import { executeLlmPrompt } from './services/llm-gateway';
import { mailService } from './services/mail-service';
import { storageService } from './services/storage-service';
import {
  isOAuthProviderConfigured,
  buildOAuthAuthorizationUrl,
  exchangeOAuthCodeForProfile,
} from './services/oauth-service';
import { renderNotFoundHtml } from './seo/seo-geo';
import {
  UserRole,
  UserStatus,
  Locale,
  InfrastructureStatus,
  LLMProviderId,
  PublicPlatformStatus,
  OAuthProviderId,
  PublicAuthConfig,
  ApiKeyScope,
  ApiKeyView,
  OrganizationPlan,
  OrganizationRole,
} from '@kore-base/shared';

interface AuthenticatedRequest extends Request {
  auth?: JwtClaims;
  apiKey?: ApiKeyView;
  authViaCookie?: boolean;
  rawBody?: Buffer;
  requestId?: string;
}

const SESSION_COOKIE_NAME = 'kore_session';
const REFRESH_COOKIE_NAME = 'kore_refresh';
const OAUTH_STATE_COOKIE = 'kore_oauth_state';
const WEBHOOK_TOLERANCE_SECONDS = 300;
const MAX_QUEUE_PAYLOAD_BYTES = 8192;
const ALLOWED_API_KEY_SCOPES: ApiKeyScope[] = [
  'metrics:read',
  'users:read',
  'storage:write',
  'llm:execute',
  'webhooks:trigger',
];
const VALID_ADMIN_SPA_PATHS = new Set([
  '/',
  '/login',
  '/dashboard',
  '/workspace',
  '/users',
  '/settings',
  '/profile',
]);

const globalRateLimiter = new RateLimiter(env.RATE_LIMIT_WINDOW_MS, env.RATE_LIMIT_MAX_REQUESTS);
const authRateLimiter = new RateLimiter(env.RATE_LIMIT_WINDOW_MS, env.AUTH_RATE_LIMIT_MAX_REQUESTS);
const authIdentityLimiter = new RateLimiter(
  env.AUTH_IDENTITY_WINDOW_MS,
  env.AUTH_IDENTITY_MAX_ATTEMPTS
);
const webhookReplayGuard = new ReplayGuard(WEBHOOK_TOLERANCE_SECONDS * 1000);
const purposeTokenReplayGuard = new ReplayGuard(10 * 60 * 1000);

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/api',
    `Max-Age=${env.JWT_EXPIRES_IN_SECONDS}`,
    'SameSite=Strict',
  ];
  if (env.IS_PRODUCTION) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/api',
    'Max-Age=0',
    'SameSite=Strict',
  ];
  if (env.IS_PRODUCTION) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function setRefreshCookie(res: Response, rawRefreshToken: string): void {
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawRefreshToken)}`,
    'HttpOnly',
    'Path=/api/auth',
    `Max-Age=${env.REFRESH_TOKEN_EXPIRES_DAYS * 86400}`,
    'SameSite=Strict',
  ];
  if (env.IS_PRODUCTION) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearRefreshCookie(res: Response): void {
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/api/auth',
    'Max-Age=0',
    'SameSite=Strict',
  ];
  if (env.IS_PRODUCTION) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function setOAuthStateCookie(res: Response, signedStateToken: string): void {
  const parts = [
    `${OAUTH_STATE_COOKIE}=${encodeURIComponent(signedStateToken)}`,
    'HttpOnly',
    'Path=/api/auth/oauth',
    'Max-Age=600',
    'SameSite=Lax',
  ];
  if (env.IS_PRODUCTION) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearOAuthStateCookie(res: Response): void {
  const parts = [
    `${OAUTH_STATE_COOKIE}=`,
    'HttpOnly',
    'Path=/api/auth/oauth',
    'Max-Age=0',
    'SameSite=Lax',
  ];
  if (env.IS_PRODUCTION) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function isOriginAllowed(originHeader: string, req: Request): boolean {
  const cleanOrigin = originHeader.trim().replace(/\/+$/, '');
  if (env.ALLOWED_ORIGINS.includes(cleanOrigin)) return true;
  const host = req.get('host');
  if (host && cleanOrigin === `${req.protocol}://${host}`) return true;
  return false;
}

function invalidateDashboardCache(): void {
  queueCacheManager.deleteCacheByPrefix('dashboard:summary:');
}

async function dispatchPublicWebRevalidation(
  paths: string[],
  triggeredBy: string
): Promise<{ webDelivered: boolean; webStatus: number }> {
  queueCacheManager.deleteCache('public:platform:status');
  if (!env.REVALIDATE_WEBHOOK_URL) {
    return { webDelivered: false, webStatus: 0 };
  }
  const rawPayload = Buffer.from(
    JSON.stringify({
      event: 'content.revalidated',
      paths,
      triggeredBy,
      timestamp: new Date().toISOString(),
    }),
    'utf8'
  );
  const timestampSec = Math.floor(Date.now() / 1000);
  const signature = signWebhookPayload(rawPayload, env.WEBHOOK_SECRET, timestampSec);
  try {
    const response = await fetch(env.REVALIDATE_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
        'X-Webhook-Timestamp': String(timestampSec),
      },
      body: rawPayload,
      signal: AbortSignal.timeout(5000),
    });
    return { webDelivered: response.ok, webStatus: response.status };
  } catch {
    return { webDelivered: false, webStatus: 0 };
  }
}

async function startServer() {
  // Connect optional external PostgreSQL pool (+ SQL migrations) and Redis/BullMQ workers
  await dbRepo.initializeExternalDrivers();
  await queueCacheManager.initialize();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  // ==========================================================================
  // 1. CORRELATION REQUEST ID, COMPRESSION & HARDENED SECURITY HEADERS
  // ==========================================================================
  app.use((req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const incomingId = req.headers['x-request-id'];
    const reqId =
      typeof incomingId === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(incomingId)
        ? incomingId
        : crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader('X-Request-Id', reqId);

    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    if (env.IS_PRODUCTION) {
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }

    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'self'",
        "form-action 'self'",
      ].join('; ')
    );

    next();
  });

  app.use(compression());

  // ==========================================================================
  // 2. LIVENESS / READINESS PROBE
  // ==========================================================================
  const healthHandler = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      service: '@kore-base/api',
      env: env.NODE_ENV,
      uptimeSec: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };
  app.get('/healthz', healthHandler);
  app.get('/api/health', healthHandler);

  // Larger JSON body limit exclusively for Base64-encoded file uploads (/api/storage/upload)
  const uploadJsonParser = express.json({ limit: '8mb' });
  const defaultJsonParser = express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      (req as AuthenticatedRequest).rawBody = Buffer.from(buf);
    },
  });

  app.use((req, res, next) => {
    if (req.path === '/api/storage/upload') {
      uploadJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  // ==========================================================================
  // 3. STRICT CORS & RATE LIMITING
  // ==========================================================================
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/public/')) {
      res.setHeader('Cache-Control', 'no-store');
    }

    const origin = req.headers.origin;
    const isWebhookRoute = req.path === '/webhooks/ingest';
    const isPublicRead = req.method === 'GET' && req.path.startsWith('/public/');

    if (typeof origin === 'string' && origin.length > 0 && !isWebhookRoute) {
      if (!isPublicRead && !isOriginAllowed(origin, req)) {
        res.status(403).json({ error: 'Origin not allowed by CORS policy' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      if (!isPublicRead) {
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-API-Key, X-Requested-With, X-Request-Id'
      );
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    const ip = getClientIp(req);
    const isAuthRoute = req.path.startsWith('/auth/');
    const limiter = isAuthRoute ? authRateLimiter : globalRateLimiter;
    const maxLimit = isAuthRoute ? env.AUTH_RATE_LIMIT_MAX_REQUESTS : env.RATE_LIMIT_MAX_REQUESTS;

    const result = limiter.consume(`${isAuthRoute ? 'auth' : 'api'}:${ip}`);
    res.setHeader('X-RateLimit-Limit', String(maxLimit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      dbRepo.appendAuditLog({
        actorId: null,
        actorEmail: 'anonymous',
        actorRole: 'unauthenticated',
        action: 'RATE_LIMIT_EXCEEDED',
        category: 'security',
        resource: req.originalUrl,
        status: 'warning',
        ipAddress: ip,
        latencyMs: 1,
        metadata: { retryAfterSeconds: result.retryAfterSeconds },
      });
      res.status(429).json({
        error: `Rate limit exceeded. Try again in ${result.retryAfterSeconds}s.`,
      });
      return;
    }
    next();
  });

  // ==========================================================================
  // 4. PUBLIC ENDPOINTS (SITE STATUS, AUTH CAPABILITIES, LOCAL UPLOADS)
  // ==========================================================================
  app.get('/api/public/status', (_req: Request, res: Response) => {
    const cacheKey = 'public:platform:status';
    let snapshot = queueCacheManager.getCache<PublicPlatformStatus>(cacheKey);
    if (!snapshot) {
      const settings = dbRepo.getSiteSettings();
      snapshot = {
        name: 'Kore Base',
        version: '2.2.0',
        status: settings.flags.maintenanceMode ? 'maintenance' : 'operational',
        locales: ['pt-BR', 'es', 'en'],
        capabilities: [
          'Native PostgreSQL Pool + Auto SQL Migrations & Redis/BullMQ',
          'Device Sessions + Rotating Refresh Tokens (Reuse Detection)',
          'Multi-Tenant Organizations, Team Invites & Scoped API Keys',
          'TOTP 2FA + Backup Codes, OAuth 2.0 PKCE & Magic Link',
          'S3 / Cloudflare R2 Storage & Real-Time Feature Flags',
        ],
        announcementBanner: settings.announcementBanner,
        headlines: {
          'pt-BR': settings.publicHeadlinePt,
          es: settings.publicHeadlineEs,
          en: settings.publicHeadlineEn,
        },
        supportEmail: settings.supportEmail,
        updatedAt: settings.updatedAt,
      };
      queueCacheManager.setCache(cacheKey, snapshot, 15);
    }
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json(snapshot);
  });

  app.get('/api/auth/public-config', (_req: Request, res: Response) => {
    const settings = dbRepo.getSiteSettings();
    const config: PublicAuthConfig = {
      flags: settings.flags,
      oauth: {
        google: {
          configured: isOAuthProviderConfigured('google'),
          devSandboxAvailable: env.OAUTH_DEV_SANDBOX,
        },
        github: {
          configured: isOAuthProviderConfigured('github'),
          devSandboxAvailable: env.OAUTH_DEV_SANDBOX,
        },
      },
    };
    res.json(config);
  });

  app.get('/api/public/uploads/:key', (req: Request, res: Response) => {
    const storageKey = String(req.params.key || '');
    const record = dbRepo.findStoredFileByKey(storageKey);
    const localPath = storageService.resolveLocalFilePath(storageKey);
    if (!localPath) {
      res.status(404).json({ error: 'Object not found' });
      return;
    }
    const mimeType = record?.mimeType || 'application/octet-stream';
    const isInlineImage = mimeType.startsWith('image/');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      isInlineImage
        ? 'inline'
        : `attachment; filename="${(record?.originalName || storageKey).replace(/"/g, '')}"`
    );
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(localPath);
  });

  // ==========================================================================
  // 5. JWT + SCOPED API KEY (kb_live_...) + DEVICE SESSION & RBAC MIDDLEWARES
  // ==========================================================================
  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const apiKeyHeader = req.headers['x-api-key'];
    const rawApiKeyCandidate =
      typeof apiKeyHeader === 'string' && apiKeyHeader.startsWith('kb_live_')
        ? apiKeyHeader.trim()
        : header && header.startsWith('Bearer kb_live_')
          ? header.slice('Bearer '.length).trim()
          : '';

    // Branch A: Scoped Machine API Key Authentication (`kb_live_...`)
    if (rawApiKeyCandidate) {
      const verifiedKey = dbRepo.verifyScopedApiKey(rawApiKeyCandidate);
      if (!verifiedKey) {
        res.status(401).json({ error: 'Invalid, expired, or revoked API key' });
        return;
      }
      const owner = dbRepo.findStoredUserById(verifiedKey.ownerId);
      if (!owner || owner.status === UserStatus.SUSPENDED) {
        res.status(403).json({ error: 'API key owner account is suspended or removed' });
        return;
      }
      req.apiKey = verifiedKey;
      req.auth = {
        sub: owner.id,
        email: owner.email,
        role: owner.role,
        tv: owner.tokenVersion ?? 0,
        iat: 0,
        exp: 0,
        iss: 'kore-api-key',
      };
      next();
      return;
    }

    // Branch B: Interactive User JWT (Bearer header or HttpOnly cookie)
    let token = '';
    let viaCookie = false;

    if (header && header.startsWith('Bearer ')) {
      token = header.slice('Bearer '.length).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[SESSION_COOKIE_NAME]) {
        token = cookies[SESSION_COOKIE_NAME];
        viaCookie = true;
      }
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication token required' });
      return;
    }

    if (viaCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const fetchSite = req.headers['sec-fetch-site'];
      if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
        res.status(403).json({ error: 'Cross-site cookie request blocked' });
        return;
      }
    }

    const claims = verifyJwt(token, env.JWT_SECRET);
    if (!claims) {
      if (viaCookie) clearSessionCookie(res);
      res.status(401).json({ error: 'Invalid or expired JWT token' });
      return;
    }

    const storedUser = dbRepo.findStoredUserById(claims.sub);
    if (!storedUser || storedUser.status === UserStatus.SUSPENDED) {
      if (viaCookie) clearSessionCookie(res);
      res.status(403).json({ error: 'Account suspended or removed' });
      return;
    }

    if ((storedUser.tokenVersion ?? 0) !== claims.tv) {
      if (viaCookie) clearSessionCookie(res);
      res.status(401).json({ error: 'Session revoked. Please sign in again.' });
      return;
    }

    if (claims.sid && !dbRepo.validateAndTouchSession(claims.sid, storedUser.id)) {
      if (viaCookie) clearSessionCookie(res);
      res.status(401).json({ error: 'Device session revoked or expired. Please sign in again.' });
      return;
    }

    req.authViaCookie = viaCookie;
    req.auth = {
      ...claims,
      role: storedUser.role,
      email: storedUser.email,
      tv: storedUser.tokenVersion ?? 0,
    };
    next();
  };

  /** Blocks machine API keys from calling interactive account/credential management endpoints. */
  const requireInteractiveSession = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (req.apiKey) {
      res.status(403).json({
        error: 'Interactive user session required (API keys cannot manage credentials or settings)',
      });
      return;
    }
    next();
  };

  /** Enforces least-privilege scope when authenticated via a `kb_live_...` API key. */
  const requireScope =
    (scope: ApiKeyScope) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (!req.apiKey) {
        next();
        return;
      }
      if (!req.apiKey.scopes.includes(scope)) {
        dbRepo.appendAuditLog({
          actorId: req.auth?.sub || null,
          actorEmail: req.auth?.email || 'apikey',
          actorRole: 'apikey',
          action: 'API_KEY_SCOPE_DENIED',
          category: 'security',
          resource: req.originalUrl,
          status: 'warning',
          ipAddress: getClientIp(req),
          latencyMs: 1,
          metadata: { keyPrefix: req.apiKey.keyPrefix, requiredScope: scope },
        });
        res.status(403).json({ error: `API key lacks required scope: ${scope}` });
        return;
      }
      next();
    };

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (
      !req.auth ||
      !canAccessResource({
        actorRole: req.auth.role,
        actorId: req.auth.sub,
        requiredRole: UserRole.ADMIN,
      })
    ) {
      dbRepo.appendAuditLog({
        actorId: req.auth?.sub || null,
        actorEmail: req.auth?.email || 'unknown',
        actorRole: req.auth?.role || 'none',
        action: 'RBAC_ACCESS_DENIED',
        category: 'security',
        resource: req.originalUrl,
        status: 'error',
        ipAddress: getClientIp(req),
        latencyMs: 1,
        metadata: { requiredRole: UserRole.ADMIN },
      });
      res.status(403).json({ error: 'Forbidden: Administrator role required' });
      return;
    }
    next();
  };

  /**
   * Central post-primary-auth gate: enforces maintenance mode, challenges for 2FA if enabled on the account,
   * or issues the final session JWT + HttpOnly cookie.
   */
  function issueSessionOrMfaChallenge(params: {
    res: Response;
    stored: StoredUser;
    ip: string;
    userAgent?: string;
    source: 'password' | 'oauth_google' | 'oauth_github' | 'magic_link';
    resource: string;
    startMs: number;
  }): void {
    const { res, stored, ip, userAgent, source, resource, startMs } = params;
    const settings = dbRepo.getSiteSettings();

    if (settings.flags.maintenanceMode && stored.role !== UserRole.ADMIN) {
      res.status(503).json({
        error: 'Maintenance mode active: sign-in is temporarily restricted to administrators.',
      });
      return;
    }

    if (stored.twoFactorEnabled && stored.twoFactorSecretEnc) {
      const mfaChallengeToken = signPurposeToken(
        'mfa_challenge',
        { sub: stored.id, src: source },
        env.JWT_SECRET,
        300
      );
      dbRepo.appendAuditLog({
        actorId: stored.id,
        actorEmail: stored.email,
        actorRole: stored.role,
        action: 'AUTH_MFA_CHALLENGE_ISSUED',
        category: 'auth',
        resource,
        status: 'success',
        ipAddress: ip,
        latencyMs: Date.now() - startMs,
        metadata: { source },
      });
      res.json({
        mfaRequired: true,
        mfaChallengeToken,
      });
      return;
    }

    authIdentityLimiter.reset(`login:${stored.email}`);
    const verifiedUser = dbRepo.recordSuccessfulLogin(stored.id)!;
    const { sessionId, rawRefreshToken } = dbRepo.createDeviceSession({
      userId: verifiedUser.id,
      ipAddress: ip,
      userAgent,
    });
    const token = signJwt(
      {
        sub: verifiedUser.id,
        email: verifiedUser.email,
        role: verifiedUser.role,
        tv: stored.tokenVersion ?? 0,
        sid: sessionId,
      },
      env.JWT_SECRET,
      env.JWT_EXPIRES_IN_SECONDS
    );

    setSessionCookie(res, token);
    setRefreshCookie(res, rawRefreshToken);
    invalidateDashboardCache();
    dbRepo.appendAuditLog({
      actorId: verifiedUser.id,
      actorEmail: verifiedUser.email,
      actorRole: verifiedUser.role,
      action: `AUTH_LOGIN_${source.toUpperCase()}`,
      category: 'auth',
      resource,
      status: 'success',
      ipAddress: ip,
      latencyMs: Date.now() - startMs,
      metadata: {
        role: verifiedUser.role,
        requireAdminMfaPolicy:
          settings.flags.requireAdminMfa &&
          verifiedUser.role === UserRole.ADMIN &&
          !verifiedUser.twoFactorEnabled,
      },
    });

    res.json({
      token,
      user: verifiedUser,
      requireAdminMfaSetup:
        settings.flags.requireAdminMfa &&
        verifiedUser.role === UserRole.ADMIN &&
        !verifiedUser.twoFactorEnabled,
    });
  }

  // ==========================================================================
  // 6. AUTHENTICATION, 2FA, OAUTH PKCE, MAGIC LINK & VERIFICATION ROUTES
  // ==========================================================================
  app.post(
    '/api/auth/login',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ip = getClientIp(req);
      const email = sanitizeInput(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !password || password.length > PASSWORD_MAX_LENGTH) {
        res.status(400).json({ error: 'Valid email and password are required' });
        return;
      }

      const identityCheck = authIdentityLimiter.consume(`login:${email}`);
      if (!identityCheck.allowed) {
        res.setHeader('Retry-After', String(identityCheck.retryAfterSeconds));
        dbRepo.appendAuditLog({
          actorId: null,
          actorEmail: maskEmail(email),
          actorRole: 'anonymous',
          action: 'AUTH_ACCOUNT_RATE_LIMITED',
          category: 'security',
          resource: '/api/auth/login',
          status: 'warning',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: { retryAfterSeconds: identityCheck.retryAfterSeconds },
        });
        res.status(429).json({
          error: `Too many sign-in attempts for this account. Try again in ${identityCheck.retryAfterSeconds}s.`,
        });
        return;
      }

      const stored = dbRepo.findStoredUserByEmail(email);
      const passwordOk = stored
        ? await dbRepo.verifyPasswordFor(stored, password)
        : await verifyAgainstDummyHash(password);

      if (!stored || !passwordOk || stored.status === UserStatus.SUSPENDED) {
        const reason = !stored
          ? 'Unknown email'
          : stored.status === UserStatus.SUSPENDED
            ? 'Account suspended'
            : 'Invalid password';
        dbRepo.appendAuditLog({
          actorId: stored?.id ?? null,
          actorEmail: stored ? stored.email : maskEmail(email),
          actorRole: stored?.role ?? 'anonymous',
          action:
            stored?.status === UserStatus.SUSPENDED ? 'AUTH_LOGIN_SUSPENDED' : 'AUTH_LOGIN_FAILED',
          category: 'auth',
          resource: '/api/auth/login',
          status: 'warning',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: { reason },
        });
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      issueSessionOrMfaChallenge({
        res,
        stored,
        ip,
        userAgent: req.headers['user-agent'],
        source: 'password',
        resource: '/api/auth/login',
        startMs: start,
      });
    })
  );

  // TOTP 2FA + Single-Use Backup Code Verification during Sign-In
  app.post('/api/auth/2fa/verify-login', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const ip = getClientIp(req);
    const challengeToken = typeof req.body?.challengeToken === 'string' ? req.body.challengeToken : '';
    const code = sanitizeInput(req.body?.code, 32);

    const challenge = verifyPurposeToken<{ sub: string; src: string }>(
      challengeToken,
      'mfa_challenge',
      env.JWT_SECRET
    );
    if (!challenge || !code) {
      res.status(401).json({ error: 'Invalid or expired 2FA challenge. Please sign in again.' });
      return;
    }

    const stored = dbRepo.findStoredUserById(challenge.sub);
    if (!stored || stored.status === UserStatus.SUSPENDED || !stored.twoFactorEnabled || !stored.twoFactorSecretEnc) {
      res.status(401).json({ error: '2FA verification unavailable for this account' });
      return;
    }

    const identityCheck = authIdentityLimiter.consume(`mfa:${stored.email}`);
    if (!identityCheck.allowed) {
      res.setHeader('Retry-After', String(identityCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many 2FA attempts. Try again in ${identityCheck.retryAfterSeconds}s.`,
      });
      return;
    }

    const secretBase32 = decryptSecretAtRest(stored.twoFactorSecretEnc, env.JWT_SECRET);
    if (!secretBase32) {
      res.status(500).json({ error: 'Could not decrypt 2FA secret' });
      return;
    }

    let verifiedBy: 'totp' | 'backup_code' | null = null;
    const totpCheck = verifyTotpCode(secretBase32, code, Date.now(), stored.twoFactorLastStep);
    if (totpCheck.valid && totpCheck.matchedStep !== undefined) {
      dbRepo.recordTotpStepUsed(stored.id, totpCheck.matchedStep);
      verifiedBy = 'totp';
    } else if (dbRepo.consumeBackupCode(stored.id, hashBackupCode(code))) {
      verifiedBy = 'backup_code';
    }

    if (!verifiedBy) {
      dbRepo.appendAuditLog({
        actorId: stored.id,
        actorEmail: stored.email,
        actorRole: stored.role,
        action: 'AUTH_2FA_FAILED',
        category: 'security',
        resource: '/api/auth/2fa/verify-login',
        status: 'warning',
        ipAddress: ip,
        latencyMs: Date.now() - start,
        metadata: {},
      });
      res.status(401).json({ error: 'Invalid 2FA code or already-used backup code' });
      return;
    }

    if (!purposeTokenReplayGuard.checkAndRemember(`mfa_jti:${challenge.jti}`)) {
      res.status(401).json({ error: '2FA challenge already consumed' });
      return;
    }

    authIdentityLimiter.reset(`mfa:${stored.email}`);
    authIdentityLimiter.reset(`login:${stored.email}`);
    const verifiedUser = dbRepo.recordSuccessfulLogin(stored.id)!;
    const { sessionId, rawRefreshToken } = dbRepo.createDeviceSession({
      userId: verifiedUser.id,
      ipAddress: ip,
      userAgent: req.headers['user-agent'],
    });
    const token = signJwt(
      {
        sub: verifiedUser.id,
        email: verifiedUser.email,
        role: verifiedUser.role,
        tv: stored.tokenVersion ?? 0,
        sid: sessionId,
      },
      env.JWT_SECRET,
      env.JWT_EXPIRES_IN_SECONDS
    );

    setSessionCookie(res, token);
    setRefreshCookie(res, rawRefreshToken);
    invalidateDashboardCache();
    dbRepo.appendAuditLog({
      actorId: verifiedUser.id,
      actorEmail: verifiedUser.email,
      actorRole: verifiedUser.role,
      action: 'AUTH_2FA_VERIFIED',
      category: 'auth',
      resource: '/api/auth/2fa/verify-login',
      status: 'success',
      ipAddress: ip,
      latencyMs: Date.now() - start,
      metadata: { method: verifiedBy, primarySource: challenge.src },
    });

    res.json({ token, user: verifiedUser });
  });

  app.post(
    '/api/auth/register',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ip = getClientIp(req);
      const settings = dbRepo.getSiteSettings();

      if (!settings.flags.registrationEnabled || settings.flags.maintenanceMode) {
        res.status(403).json({
          error: 'Public account registration is currently disabled.',
        });
        return;
      }

      const name = sanitizeInput(req.body?.name, 120);
      const email = sanitizeInput(req.body?.email, 160).toLowerCase();
      const department = sanitizeInput(req.body?.department || 'Operations', 100);
      const locale = (['pt-BR', 'es', 'en'].includes(req.body?.locale)
        ? req.body.locale
        : 'pt-BR') as Locale;
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!name || !isValidEmail(email)) {
        res.status(400).json({ error: 'Valid name and email are required' });
        return;
      }

      const policyError = validatePasswordPolicy(password, env.PASSWORD_MIN_LENGTH);
      if (policyError) {
        res.status(400).json({ error: passwordPolicyMessage(env.PASSWORD_MIN_LENGTH) });
        return;
      }

      if (dbRepo.findStoredUserByEmail(email)) {
        await verifyAgainstDummyHash(password);
        dbRepo.appendAuditLog({
          actorId: null,
          actorEmail: maskEmail(email),
          actorRole: 'anonymous',
          action: 'AUTH_REGISTER_CONFLICT',
          category: 'auth',
          resource: '/api/auth/register',
          status: 'warning',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: {},
        });
        res
          .status(400)
          .json({ error: 'Unable to complete registration with the provided details' });
        return;
      }

      try {
        const user = await dbRepo.createUser({
          name,
          email,
          passwordPlain: password,
          role: UserRole.CLIENT,
          status: UserStatus.ACTIVE,
          locale,
          department,
          emailVerified: false,
        });

        // Automatically dispatch Email Verification token
        const { rawToken: verifyToken, tokenHash } = generatePrefixedToken('ev');
        dbRepo.storeOneTimeToken({
          userId: user.id,
          email: user.email,
          tokenHash,
          purpose: 'email_verification',
          expiresInMinutes: 30,
        });
        void mailService
          .sendEmailVerification({
            to: user.email,
            userName: user.name,
            rawToken: verifyToken,
            verifyUrl: `${env.ADMIN_URL}/?verify_email=${encodeURIComponent(verifyToken)}`,
          })
          .catch(() => undefined);

        const { sessionId, rawRefreshToken } = dbRepo.createDeviceSession({
          userId: user.id,
          ipAddress: ip,
          userAgent: req.headers['user-agent'],
        });
        const token = signJwt(
          { sub: user.id, email: user.email, role: user.role, tv: 0, sid: sessionId },
          env.JWT_SECRET,
          env.JWT_EXPIRES_IN_SECONDS
        );

        setSessionCookie(res, token);
        setRefreshCookie(res, rawRefreshToken);
        invalidateDashboardCache();
        dbRepo.appendAuditLog({
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'AUTH_REGISTER_CLIENT',
          category: 'auth',
          resource: '/api/auth/register',
          status: 'success',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: { department: user.department },
        });

        res.status(201).json({
          token,
          user,
          ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devVerificationToken: verifyToken } : {}),
        });
      } catch {
        res
          .status(400)
          .json({ error: 'Unable to complete registration with the provided details' });
      }
    })
  );

  // Email Verification Endpoints
  app.post('/api/profile/send-verification', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = dbRepo.findUserById(req.auth!.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (user.emailVerified) {
      res.json({ dispatched: false, alreadyVerified: true });
      return;
    }

    const { rawToken, tokenHash } = generatePrefixedToken('ev');
    dbRepo.storeOneTimeToken({
      userId: user.id,
      email: user.email,
      tokenHash,
      purpose: 'email_verification',
      expiresInMinutes: 30,
    });

    void mailService
      .sendEmailVerification({
        to: user.email,
        userName: user.name,
        rawToken,
        verifyUrl: `${env.ADMIN_URL}/?verify_email=${encodeURIComponent(rawToken)}`,
      })
      .catch(() => undefined);

    dbRepo.appendAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'EMAIL_VERIFICATION_SENT',
      category: 'mail',
      resource: '/api/profile/send-verification',
      status: 'success',
      ipAddress: getClientIp(req),
      latencyMs: Date.now() - start,
      metadata: {},
    });

    res.json({
      dispatched: true,
      ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devPreviewToken: rawToken } : {}),
    });
  });

  app.post('/api/auth/verify-email', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const rawToken = sanitizeInput(req.body?.token, 160);
    if (!rawToken) {
      res.status(400).json({ error: 'Verification token is required' });
      return;
    }
    const updatedUser = dbRepo.consumeEmailVerification(rawToken);
    if (!updatedUser) {
      res.status(400).json({ error: 'Invalid or expired email verification token' });
      return;
    }
    dbRepo.appendAuditLog({
      actorId: updatedUser.id,
      actorEmail: updatedUser.email,
      actorRole: updatedUser.role,
      action: 'AUTH_EMAIL_VERIFIED',
      category: 'auth',
      resource: '/api/auth/verify-email',
      status: 'success',
      ipAddress: getClientIp(req),
      latencyMs: Date.now() - start,
      metadata: {},
    });
    res.json({ verified: true, user: updatedUser });
  });

  // Passwordless Magic Link Endpoints
  app.post('/api/auth/magic-link/request', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const ip = getClientIp(req);
    const settings = dbRepo.getSiteSettings();
    if (!settings.flags.magicLinkEnabled) {
      res.status(403).json({ error: 'Magic Link authentication is currently disabled' });
      return;
    }

    const email = sanitizeInput(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const identityCheck = authIdentityLimiter.consume(`magic:${email}`);
    if (!identityCheck.allowed) {
      res.setHeader('Retry-After', String(identityCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many Magic Link requests. Try again in ${identityCheck.retryAfterSeconds}s.`,
      });
      return;
    }

    const user = dbRepo.findStoredUserByEmail(email);
    if (!user || user.status === UserStatus.SUSPENDED) {
      dbRepo.appendAuditLog({
        actorId: user?.id ?? null,
        actorEmail: user ? user.email : maskEmail(email),
        actorRole: 'anonymous',
        action: 'AUTH_MAGIC_LINK_UNKNOWN_OR_SUSPENDED',
        category: 'mail',
        resource: '/api/auth/magic-link/request',
        status: 'warning',
        ipAddress: ip,
        latencyMs: Date.now() - start,
        metadata: {},
      });
      res.json({
        dispatched: true,
        ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devPreviewToken: null } : {}),
      });
      return;
    }

    const { rawToken, tokenHash } = generatePrefixedToken('ml');
    dbRepo.storeOneTimeToken({
      userId: user.id,
      email: user.email,
      tokenHash,
      purpose: 'magic_link',
      expiresInMinutes: 15,
    });

    void mailService
      .sendMagicLinkEmail({
        to: user.email,
        userName: user.name,
        rawToken,
        magicUrl: `${env.ADMIN_URL}/?magic_token=${encodeURIComponent(rawToken)}`,
      })
      .then((delivery) => {
        dbRepo.appendAuditLog({
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: 'AUTH_MAGIC_LINK_DISPATCHED',
          category: 'mail',
          resource: '/api/auth/magic-link/request',
          status: 'success',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: { provider: delivery.provider, status: delivery.status },
        });
      })
      .catch(() => undefined);

    res.json({
      dispatched: true,
      ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devPreviewToken: rawToken } : {}),
    });
  });

  app.post('/api/auth/magic-link/verify', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const ip = getClientIp(req);
    const settings = dbRepo.getSiteSettings();
    if (!settings.flags.magicLinkEnabled) {
      res.status(403).json({ error: 'Magic Link authentication is currently disabled' });
      return;
    }

    const rawToken = sanitizeInput(req.body?.token, 160);
    if (!rawToken) {
      res.status(400).json({ error: 'Magic Link token is required' });
      return;
    }

    const stored = dbRepo.consumeMagicLink(rawToken);
    if (!stored) {
      dbRepo.appendAuditLog({
        actorId: null,
        actorEmail: 'anonymous',
        actorRole: 'anonymous',
        action: 'AUTH_MAGIC_LINK_INVALID',
        category: 'security',
        resource: '/api/auth/magic-link/verify',
        status: 'error',
        ipAddress: ip,
        latencyMs: Date.now() - start,
        metadata: {},
      });
      res.status(400).json({ error: 'Invalid or expired Magic Link token' });
      return;
    }

    issueSessionOrMfaChallenge({
      res,
      stored,
      ip,
      userAgent: req.headers['user-agent'],
      source: 'magic_link',
      resource: '/api/auth/magic-link/verify',
      startMs: start,
    });
  });

  // OAuth 2.0 + PKCE (Google & GitHub)
  app.get('/api/auth/oauth/:provider/start', (req: Request, res: Response) => {
    const provider = req.params.provider as OAuthProviderId;
    if (provider !== 'google' && provider !== 'github') {
      res.status(400).json({ error: 'Unsupported OAuth provider' });
      return;
    }
    const settings = dbRepo.getSiteSettings();
    if (!settings.flags.socialLoginEnabled) {
      res.status(403).json({ error: 'Social login is disabled by policy' });
      return;
    }
    if (!isOAuthProviderConfigured(provider)) {
      res.status(501).json({
        error: `${provider} OAuth credentials are not configured in .env`,
      });
      return;
    }

    const state = crypto.randomBytes(24).toString('base64url');
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const signedState = signPurposeToken(
      'oauth_state',
      { provider, state, codeVerifier },
      env.JWT_SECRET,
      600
    );
    setOAuthStateCookie(res, signedState);
    res.redirect(302, buildOAuthAuthorizationUrl({ provider, state, codeChallenge }));
  });

  app.get(
    '/api/auth/oauth/:provider/callback',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const provider = req.params.provider as OAuthProviderId;
      if (provider !== 'google' && provider !== 'github') {
        res.redirect(302, `${env.ADMIN_URL}/?oauth_error=unsupported_provider`);
        return;
      }

      const cookies = parseCookies(req.headers.cookie);
      const rawStateCookie = cookies[OAUTH_STATE_COOKIE] || '';
      clearOAuthStateCookie(res);

      const stateClaims = verifyPurposeToken<{
        provider: OAuthProviderId;
        state: string;
        codeVerifier: string;
      }>(rawStateCookie, 'oauth_state', env.JWT_SECRET);

      const queryState = typeof req.query.state === 'string' ? req.query.state : '';
      const code = typeof req.query.code === 'string' ? req.query.code : '';

      if (
        !stateClaims ||
        stateClaims.provider !== provider ||
        !queryState ||
        stateClaims.state !== queryState ||
        !code
      ) {
        res.redirect(302, `${env.ADMIN_URL}/?oauth_error=invalid_state`);
        return;
      }

      const settings = dbRepo.getSiteSettings();
      if (!settings.flags.socialLoginEnabled) {
        res.redirect(302, `${env.ADMIN_URL}/?oauth_error=social_disabled`);
        return;
      }

      try {
        const profile = await exchangeOAuthCodeForProfile({
          provider,
          code,
          codeVerifier: stateClaims.codeVerifier,
        });

        const linked = await dbRepo.findOrLinkOAuthUser({
          provider,
          email: profile.email,
          name: profile.name,
          avatarUrl: profile.avatarUrl,
          allowCreate: settings.flags.registrationEnabled && !settings.flags.maintenanceMode,
        });

        if (!linked || linked.stored.status === UserStatus.SUSPENDED) {
          res.redirect(302, `${env.ADMIN_URL}/?oauth_error=account_unavailable`);
          return;
        }

        const handoffTicket = signPurposeToken(
          'oauth_handoff',
          { sub: linked.stored.id, provider },
          env.JWT_SECRET,
          60
        );
        res.redirect(
          302,
          `${env.ADMIN_URL}/?oauth_ticket=${encodeURIComponent(handoffTicket)}`
        );
      } catch {
        res.redirect(302, `${env.ADMIN_URL}/?oauth_error=exchange_failed`);
      }
    })
  );

  app.post('/api/auth/oauth/exchange', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const ticket = typeof req.body?.ticket === 'string' ? req.body.ticket : '';
    const claims = verifyPurposeToken<{ sub: string; provider: OAuthProviderId }>(
      ticket,
      'oauth_handoff',
      env.JWT_SECRET
    );
    if (!claims || !purposeTokenReplayGuard.checkAndRemember(`oauth_ticket:${claims.jti}`)) {
      res.status(401).json({ error: 'Invalid or expired OAuth sign-in ticket' });
      return;
    }

    const stored = dbRepo.findStoredUserById(claims.sub);
    if (!stored || stored.status === UserStatus.SUSPENDED) {
      res.status(403).json({ error: 'Account unavailable' });
      return;
    }

    issueSessionOrMfaChallenge({
      res,
      stored,
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
      source: claims.provider === 'google' ? 'oauth_google' : 'oauth_github',
      resource: '/api/auth/oauth/exchange',
      startMs: start,
    });
  });

  // Zero-config Local Development OAuth Sandbox (strictly disabled in production)
  app.post(
    '/api/auth/oauth/dev-simulate',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      if (env.IS_PRODUCTION || !env.OAUTH_DEV_SANDBOX) {
        res.status(403).json({ error: 'OAuth development sandbox is disabled in production' });
        return;
      }

      const settings = dbRepo.getSiteSettings();
      if (!settings.flags.socialLoginEnabled) {
        res.status(403).json({ error: 'Social login is currently disabled by Feature Flag' });
        return;
      }

      const provider: OAuthProviderId = req.body?.provider === 'github' ? 'github' : 'google';
      const defaultEmail =
        provider === 'google' ? 'oauth.google@kore.dev' : 'oauth.github@kore.dev';
      const email = sanitizeInput(req.body?.email || defaultEmail, 160).toLowerCase();
      const name = sanitizeInput(
        req.body?.name || (provider === 'google' ? 'Marina Google OAuth' : 'Thiago GitHub OAuth'),
        120
      );

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Valid email is required' });
        return;
      }

      const linked = await dbRepo.findOrLinkOAuthUser({
        provider,
        email,
        name,
        avatarUrl: null,
        allowCreate: settings.flags.registrationEnabled || Boolean(dbRepo.findStoredUserByEmail(email)),
      });

      if (!linked || linked.stored.status === UserStatus.SUSPENDED) {
        res.status(403).json({ error: 'Account registration disabled or account suspended' });
        return;
      }

      issueSessionOrMfaChallenge({
        res,
        stored: linked.stored,
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        source: provider === 'google' ? 'oauth_google' : 'oauth_github',
        resource: '/api/auth/oauth/dev-simulate',
        startMs: start,
      });
    })
  );

  // Rotating Refresh Token Endpoint (with stolen-token reuse detection)
  app.post('/api/auth/refresh', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const ip = getClientIp(req);
    const fetchSite = req.headers['sec-fetch-site'];
    if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      res.status(403).json({ error: 'Cross-site refresh request blocked' });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh =
      cookies[REFRESH_COOKIE_NAME] ||
      (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '');

    const outcome = dbRepo.rotateRefreshSession(rawRefresh, ip);
    if (outcome.status === 'reuse_detected') {
      clearSessionCookie(res);
      clearRefreshCookie(res);
      const targetUser = dbRepo.findStoredUserById(outcome.session.userId);
      dbRepo.appendAuditLog({
        actorId: outcome.session.userId,
        actorEmail: targetUser?.email || 'unknown',
        actorRole: targetUser?.role || 'unknown',
        action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
        category: 'security',
        resource: '/api/auth/refresh',
        status: 'error',
        ipAddress: ip,
        latencyMs: Date.now() - start,
        metadata: { revokedSessionId: outcome.session.id },
      });
      res
        .status(401)
        .json({ error: 'Refresh token reuse detected. Device session revoked for safety.' });
      return;
    }

    if (outcome.status === 'invalid') {
      clearSessionCookie(res);
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Invalid or expired refresh token' });
      return;
    }

    const stored = dbRepo.findStoredUserById(outcome.session.userId);
    if (!stored || stored.status === UserStatus.SUSPENDED) {
      clearSessionCookie(res);
      clearRefreshCookie(res);
      res.status(403).json({ error: 'Account unavailable' });
      return;
    }

    const publicUser = dbRepo.toPublicUser(stored);
    const token = signJwt(
      {
        sub: publicUser.id,
        email: publicUser.email,
        role: publicUser.role,
        tv: stored.tokenVersion ?? 0,
        sid: outcome.session.id,
      },
      env.JWT_SECRET,
      env.JWT_EXPIRES_IN_SECONDS
    );

    setSessionCookie(res, token);
    setRefreshCookie(res, outcome.newRawRefreshToken);
    res.json({ token, user: publicUser });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    if (req.auth?.sid && req.query.all !== 'true') {
      dbRepo.revokeSessionById(req.auth.sub, req.auth.sid);
    } else {
      dbRepo.revokeSessions(req.auth!.sub);
    }
    clearSessionCookie(res);
    clearRefreshCookie(res);
    dbRepo.appendAuditLog({
      actorId: req.auth!.sub,
      actorEmail: req.auth!.email,
      actorRole: req.auth!.role,
      action: 'AUTH_LOGOUT',
      category: 'auth',
      resource: '/api/auth/logout',
      status: 'success',
      ipAddress: getClientIp(req),
      latencyMs: Date.now() - start,
      metadata: {
        scope: req.auth?.sid && req.query.all !== 'true' ? 'current_device' : 'all_devices',
      },
    });
    res.json({ success: true });
  });

  app.post(
    '/api/auth/forgot-password',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ip = getClientIp(req);
      const email = sanitizeInput(req.body?.email, 160).toLowerCase();
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Valid email is required' });
        return;
      }

      const identityCheck = authIdentityLimiter.consume(`forgot:${email}`);
      if (!identityCheck.allowed) {
        res.setHeader('Retry-After', String(identityCheck.retryAfterSeconds));
        res.status(429).json({
          error: `Too many recovery requests. Try again in ${identityCheck.retryAfterSeconds}s.`,
        });
        return;
      }

      const user = dbRepo.findStoredUserByEmail(email);
      if (!user) {
        dbRepo.appendAuditLog({
          actorId: null,
          actorEmail: maskEmail(email),
          actorRole: 'anonymous',
          action: 'AUTH_RECOVERY_UNKNOWN_EMAIL',
          category: 'mail',
          resource: '/api/auth/forgot-password',
          status: 'warning',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: {},
        });
        res.json({
          dispatched: true,
          ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devPreviewToken: null } : {}),
        });
        return;
      }

      const { rawToken, tokenHash } = generateRecoveryToken();
      dbRepo.storePasswordReset({
        userId: user.id,
        email: user.email,
        tokenHash,
        expiresInMinutes: 30,
      });

      void mailService
        .sendPasswordRecoveryEmail({
          to: user.email,
          userName: user.name,
          rawToken,
        })
        .then((delivery) => {
          dbRepo.appendAuditLog({
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: 'AUTH_RECOVERY_TOKEN_DISPATCHED',
            category: 'mail',
            resource: '/api/auth/forgot-password',
            status: 'success',
            ipAddress: ip,
            latencyMs: Date.now() - start,
            metadata: {
              mailProvider: delivery.provider,
              deliveryStatus: delivery.status,
              bullmqJobId: delivery.jobId,
            },
          });
        })
        .catch((err) => {
          console.error('[mail] Async recovery dispatch error', err);
        });

      res.json({
        dispatched: true,
        ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devPreviewToken: rawToken } : {}),
      });
    })
  );

  app.post(
    '/api/auth/reset-password',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ip = getClientIp(req);
      const rawToken = sanitizeInput(req.body?.token, 160);
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      const policyError = validatePasswordPolicy(newPassword, env.PASSWORD_MIN_LENGTH);
      if (!rawToken || policyError) {
        res.status(400).json({
          error: !rawToken
            ? 'Valid recovery token is required'
            : passwordPolicyMessage(env.PASSWORD_MIN_LENGTH),
        });
        return;
      }

      const updatedUser = await dbRepo.consumePasswordReset(rawToken, newPassword);
      if (!updatedUser) {
        dbRepo.appendAuditLog({
          actorId: null,
          actorEmail: 'anonymous',
          actorRole: 'anonymous',
          action: 'AUTH_PASSWORD_RESET_INVALID_TOKEN',
          category: 'security',
          resource: '/api/auth/reset-password',
          status: 'error',
          ipAddress: ip,
          latencyMs: Date.now() - start,
          metadata: {},
        });
        res.status(400).json({ error: 'Invalid or expired recovery token' });
        return;
      }

      clearSessionCookie(res);
      authIdentityLimiter.reset(`login:${updatedUser.email}`);
      dbRepo.appendAuditLog({
        actorId: updatedUser.id,
        actorEmail: updatedUser.email,
        actorRole: updatedUser.role,
        action: 'AUTH_PASSWORD_RESET_COMPLETED',
        category: 'auth',
        resource: '/api/auth/reset-password',
        status: 'success',
        ipAddress: ip,
        latencyMs: Date.now() - start,
        metadata: {},
      });

      res.json({ success: true });
    })
  );

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = dbRepo.findUserById(req.auth!.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const settings = dbRepo.getSiteSettings();
    res.json({
      user,
      requireAdminMfaSetup:
        settings.flags.requireAdminMfa && user.role === UserRole.ADMIN && !user.twoFactorEnabled,
    });
  });

  // ==========================================================================
  // 7. DASHBOARD METRICS (ACCESSIBLE TO ADMIN, CLIENT & metrics:read API KEYS)
  // ==========================================================================
  app.get(
    '/api/dashboard/metrics',
    requireAuth,
    requireScope('metrics:read'),
    (req: AuthenticatedRequest, res: Response) => {
      const requested = Number(req.query.days);
      const days = requested === 7 || requested === 14 ? requested : 30;
      const cacheKey = `dashboard:summary:${days}`;
      const cached = queueCacheManager.getCache(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }
      const summary = dbRepo.getDashboardSummary(days);
      queueCacheManager.setCache(cacheKey, summary, 30);
      res.json(summary);
    }
  );

  // ==========================================================================
  // 8. USER MANAGEMENT CRUD (STRICTLY ADMIN ONLY + LAST-ADMIN PROTECTION)
  // ==========================================================================
  app.get(
    '/api/users',
    requireAuth,
    requireAdmin,
    requireScope('users:read'),
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ users: dbRepo.listUsers() });
    }
  );

  app.post(
    '/api/users',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = sanitizeInput(req.body?.name, 120);
      const email = sanitizeInput(req.body?.email, 160).toLowerCase();
      const department = sanitizeInput(req.body?.department || 'General', 120);
      const role = req.body?.role === UserRole.ADMIN ? UserRole.ADMIN : UserRole.CLIENT;
      const status =
        req.body?.status === UserStatus.SUSPENDED ? UserStatus.SUSPENDED : UserStatus.ACTIVE;
      const locale = (['pt-BR', 'es', 'en'].includes(req.body?.locale)
        ? req.body.locale
        : 'pt-BR') as Locale;

      if (!name || !isValidEmail(email)) {
        res.status(400).json({ error: 'Valid name and email are required' });
        return;
      }

      const providedPassword =
        typeof req.body?.password === 'string' ? req.body.password.trim() : '';
      let password = providedPassword;
      if (password.length > 0) {
        const policyError = validatePasswordPolicy(password, env.PASSWORD_MIN_LENGTH);
        if (policyError) {
          res.status(400).json({ error: passwordPolicyMessage(env.PASSWORD_MIN_LENGTH) });
          return;
        }
      } else {
        password = generateStrongPassword();
      }

      try {
        const created = await dbRepo.createUser({
          name,
          email,
          passwordPlain: password,
          role,
          status,
          locale,
          department,
          emailVerified: true,
        });

        invalidateDashboardCache();
        dbRepo.appendAuditLog({
          actorId: req.auth!.sub,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'USER_CREATED_BY_ADMIN',
          category: 'users',
          resource: `/api/users/${created.id}`,
          status: 'success',
          ipAddress: getClientIp(req),
          latencyMs: Date.now() - start,
          metadata: { createdEmail: created.email, assignedRole: created.role },
        });

        res.status(201).json({ user: created });
      } catch (err: unknown) {
        const isDuplicate = err instanceof Error && err.message.includes('already');
        res
          .status(isDuplicate ? 409 : 400)
          .json({ error: isDuplicate ? 'E-mail already registered' : 'Could not create user' });
      }
    })
  );

  app.patch(
    '/api/users/:id',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const targetId = String(req.params.id);
      const existing = dbRepo.findStoredUserById(targetId);
      if (!existing) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const nextEmail =
        req.body?.email !== undefined ? sanitizeInput(req.body.email, 160).toLowerCase() : undefined;
      if (nextEmail !== undefined && !isValidEmail(nextEmail)) {
        res.status(400).json({ error: 'Valid email is required' });
        return;
      }

      const nextRole: UserRole | undefined =
        req.body?.role === UserRole.ADMIN || req.body?.role === UserRole.CLIENT
          ? req.body.role
          : undefined;
      const nextStatus: UserStatus | undefined =
        req.body?.status === UserStatus.ACTIVE || req.body?.status === UserStatus.SUSPENDED
          ? req.body.status
          : undefined;

      if (targetId === req.auth!.sub) {
        if (nextRole === UserRole.CLIENT || nextStatus === UserStatus.SUSPENDED) {
          res
            .status(400)
            .json({ error: 'Cannot demote or suspend your own active administrator account' });
          return;
        }
      }

      const losesActiveAdmin =
        existing.role === UserRole.ADMIN &&
        existing.status === UserStatus.ACTIVE &&
        (nextRole === UserRole.CLIENT || nextStatus === UserStatus.SUSPENDED);
      if (losesActiveAdmin && dbRepo.countActiveAdmins(targetId) === 0) {
        res
          .status(400)
          .json({ error: 'Cannot demote or suspend the last active administrator account' });
        return;
      }

      let passwordPlain: string | undefined;
      if (typeof req.body?.password === 'string' && req.body.password.trim().length > 0) {
        const candidate = req.body.password.trim();
        const policyError = validatePasswordPolicy(candidate, env.PASSWORD_MIN_LENGTH);
        if (policyError) {
          res.status(400).json({ error: passwordPolicyMessage(env.PASSWORD_MIN_LENGTH) });
          return;
        }
        passwordPlain = candidate;
      }

      try {
        const updated = await dbRepo.updateUser(targetId, {
          name: req.body?.name !== undefined ? sanitizeInput(req.body.name, 120) : undefined,
          email: nextEmail,
          department:
            req.body?.department !== undefined
              ? sanitizeInput(req.body.department, 120)
              : undefined,
          role: nextRole,
          status: nextStatus,
          locale: ['pt-BR', 'es', 'en'].includes(req.body?.locale) ? req.body.locale : undefined,
          passwordPlain,
        });

        invalidateDashboardCache();
        dbRepo.appendAuditLog({
          actorId: req.auth!.sub,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'USER_UPDATED_BY_ADMIN',
          category: 'users',
          resource: `/api/users/${targetId}`,
          status: 'success',
          ipAddress: getClientIp(req),
          latencyMs: Date.now() - start,
          metadata: { targetEmail: updated.email, role: updated.role, status: updated.status },
        });

        res.json({ user: updated });
      } catch (err: unknown) {
        const isDuplicate = err instanceof Error && err.message.includes('already');
        res
          .status(isDuplicate ? 409 : 400)
          .json({ error: isDuplicate ? 'E-mail already in use' : 'Could not update user' });
      }
    })
  );

  app.delete(
    '/api/users/:id',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const targetId = String(req.params.id);
      if (targetId === req.auth!.sub) {
        res.status(400).json({ error: 'Cannot delete your own active administrator account' });
        return;
      }

      const targetUser = dbRepo.findUserById(targetId);
      if (!targetUser) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      if (
        targetUser.role === UserRole.ADMIN &&
        targetUser.status === UserStatus.ACTIVE &&
        dbRepo.countActiveAdmins(targetId) === 0
      ) {
        res
          .status(400)
          .json({ error: 'Cannot delete the last active administrator account' });
        return;
      }

      dbRepo.deleteUser(targetId);
      invalidateDashboardCache();
      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'USER_DELETED_BY_ADMIN',
        category: 'users',
        resource: `/api/users/${targetId}`,
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { deletedEmail: targetUser.email },
      });

      res.json({ deleted: true });
    }
  );

  // ==========================================================================
  // 9. SELF PROFILE, TOTP 2FA SETUP & AVATAR ROUTES
  // ==========================================================================
  app.patch(
    '/api/profile',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const userId = req.auth!.sub;

      const updated = await dbRepo.updateUser(userId, {
        name: req.body?.name !== undefined ? sanitizeInput(req.body.name, 120) : undefined,
        department:
          req.body?.department !== undefined ? sanitizeInput(req.body.department, 120) : undefined,
        locale: ['pt-BR', 'es', 'en'].includes(req.body?.locale) ? req.body.locale : undefined,
        avatarUrl: req.body?.avatarUrl === null ? null : undefined,
      });

      dbRepo.appendAuditLog({
        actorId: userId,
        actorEmail: updated.email,
        actorRole: updated.role,
        action: 'PROFILE_UPDATED',
        category: 'profile',
        resource: '/api/profile',
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { locale: updated.locale, department: updated.department },
      });

      res.json({ user: updated });
    })
  );

  app.post(
    '/api/profile/password',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const userId = req.auth!.sub;
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      const policyError = validatePasswordPolicy(newPassword, env.PASSWORD_MIN_LENGTH);
      if (!currentPassword || policyError) {
        res.status(400).json({
          error: !currentPassword
            ? 'Current password is required'
            : passwordPolicyMessage(env.PASSWORD_MIN_LENGTH),
        });
        return;
      }

      const stored = dbRepo.findStoredUserById(userId);
      if (!stored || !(await verifyPassword(currentPassword, stored.passwordHash))) {
        dbRepo.appendAuditLog({
          actorId: userId,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'PROFILE_PASSWORD_CHANGE_FAILED',
          category: 'security',
          resource: '/api/profile/password',
          status: 'warning',
          ipAddress: getClientIp(req),
          latencyMs: Date.now() - start,
          metadata: { reason: 'Incorrect current password' },
        });
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }

      const updated = await dbRepo.updateUser(userId, { passwordPlain: newPassword });
      const newTv = dbRepo.getTokenVersion(userId);
      const rotatedToken = signJwt(
        { sub: updated.id, email: updated.email, role: updated.role, tv: newTv },
        env.JWT_SECRET,
        env.JWT_EXPIRES_IN_SECONDS
      );
      setSessionCookie(res, rotatedToken);

      dbRepo.appendAuditLog({
        actorId: userId,
        actorEmail: updated.email,
        actorRole: updated.role,
        action: 'PROFILE_PASSWORD_CHANGED',
        category: 'security',
        resource: '/api/profile/password',
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: {},
      });

      res.json({ success: true, token: rotatedToken });
    })
  );

  // TOTP 2FA Setup, Activation & Deactivation
  app.post(
    '/api/profile/2fa/setup',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.auth!.sub;
      const stored = dbRepo.findStoredUserById(userId);
      if (!stored) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      const manualKey = generateTotpSecret();
      const secretEnc = encryptSecretAtRest(manualKey, env.JWT_SECRET);
      dbRepo.savePendingTotpSecret(userId, secretEnc);

      const otpauthUrl = buildOtpAuthUri({
        issuer: 'Kore Base',
        accountEmail: stored.email,
        secretBase32: manualKey,
      });
      const svgString = await QRCode.toString(otpauthUrl, {
        type: 'svg',
        margin: 1,
        width: 180,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      const qrDataUrl = `data:image/svg+xml;base64,${Buffer.from(svgString, 'utf8').toString('base64')}`;

      res.json({
        manualKey,
        otpauthUrl,
        qrDataUrl,
      });
    })
  );

  app.post('/api/profile/2fa/enable', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const userId = req.auth!.sub;
    const code = sanitizeInput(req.body?.code, 16);
    const stored = dbRepo.findStoredUserById(userId);
    if (!stored || !stored.twoFactorPendingSecretEnc) {
      res.status(400).json({ error: 'Start 2FA setup first before confirming a code' });
      return;
    }

    const pendingSecret = decryptSecretAtRest(stored.twoFactorPendingSecretEnc, env.JWT_SECRET);
    if (!pendingSecret) {
      res.status(500).json({ error: 'Could not read pending 2FA secret' });
      return;
    }

    const check = verifyTotpCode(pendingSecret, code);
    if (!check.valid || check.matchedStep === undefined) {
      res.status(400).json({ error: 'Invalid 6-digit authenticator code' });
      return;
    }

    const { rawCodes, codeHashes } = generateBackupCodes(8);
    const updated = dbRepo.activateTotpMfa(
      userId,
      stored.twoFactorPendingSecretEnc,
      codeHashes,
      check.matchedStep
    );
    const newTv = dbRepo.getTokenVersion(userId);
    const rotatedToken = signJwt(
      { sub: updated.id, email: updated.email, role: updated.role, tv: newTv },
      env.JWT_SECRET,
      env.JWT_EXPIRES_IN_SECONDS
    );
    setSessionCookie(res, rotatedToken);

    dbRepo.appendAuditLog({
      actorId: userId,
      actorEmail: updated.email,
      actorRole: updated.role,
      action: 'PROFILE_2FA_ENABLED',
      category: 'security',
      resource: '/api/profile/2fa/enable',
      status: 'success',
      ipAddress: getClientIp(req),
      latencyMs: Date.now() - start,
      metadata: { backupCodesIssued: rawCodes.length },
    });

    res.json({
      enabled: true,
      backupCodes: rawCodes,
      user: updated,
      token: rotatedToken,
    });
  });

  app.post(
    '/api/profile/2fa/disable',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const userId = req.auth!.sub;
      const verificationInput = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const stored = dbRepo.findStoredUserById(userId);
      if (!stored || !stored.twoFactorEnabled) {
        res.status(400).json({ error: '2FA is not currently enabled' });
        return;
      }

      let authorized = false;
      if (stored.twoFactorSecretEnc) {
        const secret = decryptSecretAtRest(stored.twoFactorSecretEnc, env.JWT_SECRET);
        if (secret && verifyTotpCode(secret, verificationInput).valid) {
          authorized = true;
        }
      }
      if (!authorized && dbRepo.consumeBackupCode(userId, hashBackupCode(verificationInput))) {
        authorized = true;
      }
      if (!authorized && verificationInput.length >= 6) {
        authorized = await verifyPassword(verificationInput, stored.passwordHash);
      }

      if (!authorized) {
        res.status(401).json({
          error: 'Provide a valid 6-digit 2FA code, backup code, or your current password to disable 2FA',
        });
        return;
      }

      const updated = dbRepo.disableTotpMfa(userId);
      const newTv = dbRepo.getTokenVersion(userId);
      const rotatedToken = signJwt(
        { sub: updated.id, email: updated.email, role: updated.role, tv: newTv },
        env.JWT_SECRET,
        env.JWT_EXPIRES_IN_SECONDS
      );
      setSessionCookie(res, rotatedToken);

      dbRepo.appendAuditLog({
        actorId: userId,
        actorEmail: updated.email,
        actorRole: updated.role,
        action: 'PROFILE_2FA_DISABLED',
        category: 'security',
        resource: '/api/profile/2fa/disable',
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: {},
      });

      res.json({ disabled: true, user: updated, token: rotatedToken });
    })
  );

  // Device Sessions Management (Profile UI)
  app.get(
    '/api/profile/sessions',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      res.json({
        sessions: dbRepo.listUserSessions(req.auth!.sub, req.auth!.sid),
      });
    }
  );

  app.delete(
    '/api/profile/sessions/:sessionId',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const targetSid = String(req.params.sessionId);
      const revoked = dbRepo.revokeSessionById(req.auth!.sub, targetSid);
      if (!revoked) {
        res.status(404).json({ error: 'Device session not found' });
        return;
      }
      if (req.auth!.sid === targetSid) {
        clearSessionCookie(res);
        clearRefreshCookie(res);
      }
      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'PROFILE_DEVICE_SESSION_REVOKED',
        category: 'security',
        resource: `/api/profile/sessions/${targetSid}`,
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { isCurrent: req.auth!.sid === targetSid },
      });
      res.json({ revoked: true });
    }
  );

  app.post(
    '/api/profile/sessions/revoke-others',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const revokedCount = dbRepo.revokeOtherSessions(req.auth!.sub, req.auth!.sid);
      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'PROFILE_OTHER_SESSIONS_REVOKED',
        category: 'security',
        resource: '/api/profile/sessions/revoke-others',
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { revokedCount },
      });
      res.json({ revokedCount });
    }
  );

  // ==========================================================================
  // 9B. MULTI-TENANT ORGANIZATIONS, TEAM INVITATIONS & SCOPED API KEYS
  // ==========================================================================
  app.get('/api/organizations', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const includeAll = req.auth!.role === UserRole.ADMIN && req.query.all === 'true';
    res.json({
      organizations: dbRepo.listOrganizationsForUser(req.auth!.sub, includeAll),
    });
  });

  app.post(
    '/api/organizations',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = sanitizeInput(req.body?.name, 120);
      const plan: OrganizationPlan = ['free', 'pro', 'enterprise'].includes(req.body?.plan)
        ? req.body.plan
        : 'pro';
      if (!name) {
        res.status(400).json({ error: 'Organization name is required' });
        return;
      }
      const owner = dbRepo.findUserById(req.auth!.sub);
      if (!owner) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const organization = dbRepo.createOrganization({ name, plan, owner });
      dbRepo.appendAuditLog({
        actorId: owner.id,
        actorEmail: owner.email,
        actorRole: owner.role,
        action: 'ORGANIZATION_CREATED',
        category: 'organizations',
        resource: `/api/organizations/${organization.id}`,
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { slug: organization.slug, plan: organization.plan },
      });

      res.status(201).json({ organization });
    }
  );

  app.get(
    '/api/organizations/:orgId/members',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const orgId = String(req.params.orgId);
      const org = dbRepo.findOrganizationById(orgId);
      if (!org) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }
      const myRole = dbRepo.getOrganizationRole(orgId, req.auth!.sub);
      if (!myRole && req.auth!.role !== UserRole.ADMIN) {
        res.status(403).json({ error: 'Not a member of this organization' });
        return;
      }
      res.json(dbRepo.listOrganizationMembers(orgId));
    }
  );

  app.post(
    '/api/organizations/:orgId/invites',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const orgId = String(req.params.orgId);
      const org = dbRepo.findOrganizationById(orgId);
      if (!org) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }
      const myRole = dbRepo.getOrganizationRole(orgId, req.auth!.sub);
      const canInvite =
        req.auth!.role === UserRole.ADMIN || myRole === 'owner' || myRole === 'admin';
      if (!canInvite) {
        res.status(403).json({ error: 'Only organization owners or admins can invite members' });
        return;
      }

      const email = sanitizeInput(req.body?.email, 160).toLowerCase();
      const role: OrganizationRole = ['admin', 'member', 'seller'].includes(req.body?.role)
        ? req.body.role
        : 'member';
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Valid invitee email is required' });
        return;
      }

      const { invite, rawToken } = dbRepo.createOrganizationInvite({
        orgId,
        email,
        role,
        invitedByEmail: req.auth!.email,
      });

      void mailService
        .sendOrganizationInviteEmail({
          to: email,
          organizationName: org.name,
          invitedByEmail: req.auth!.email,
          role,
          rawToken,
        })
        .catch(() => undefined);

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'ORGANIZATION_INVITE_CREATED',
        category: 'organizations',
        resource: `/api/organizations/${orgId}/invites`,
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { invitedEmail: maskEmail(email), assignedRole: role },
      });

      res.status(201).json({
        invite,
        ...(env.AUTH_DEV_TOKEN_PREVIEW ? { devInviteToken: rawToken } : {}),
      });
    }
  );

  app.post(
    '/api/organizations/invites/accept',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const rawToken = sanitizeInput(req.body?.token, 160);
      if (!rawToken) {
        res.status(400).json({ error: 'Invitation token is required' });
        return;
      }
      const user = dbRepo.findUserById(req.auth!.sub);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      const organization = dbRepo.acceptOrganizationInvite({ rawToken, user });
      if (!organization) {
        res.status(400).json({
          error: 'Invalid, expired, or email-mismatched organization invitation token',
        });
        return;
      }

      dbRepo.appendAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'ORGANIZATION_INVITE_ACCEPTED',
        category: 'organizations',
        resource: `/api/organizations/${organization.id}`,
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { slug: organization.slug },
      });

      res.json({ organization });
    }
  );

  app.delete(
    '/api/organizations/:orgId/members/:userId',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const orgId = String(req.params.orgId);
      const targetUserId = String(req.params.userId);
      const myRole = dbRepo.getOrganizationRole(orgId, req.auth!.sub);
      const allowed =
        req.auth!.role === UserRole.ADMIN ||
        myRole === 'owner' ||
        myRole === 'admin' ||
        targetUserId === req.auth!.sub;
      if (!allowed) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      try {
        const removed = dbRepo.removeOrganizationMember(orgId, targetUserId);
        if (!removed) {
          res.status(404).json({ error: 'Member not found' });
          return;
        }
        dbRepo.appendAuditLog({
          actorId: req.auth!.sub,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'ORGANIZATION_MEMBER_REMOVED',
          category: 'organizations',
          resource: `/api/organizations/${orgId}/members/${targetUserId}`,
          status: 'warning',
          ipAddress: getClientIp(req),
          latencyMs: Date.now() - start,
          metadata: {},
        });
        res.json({ removed: true });
      } catch (err: unknown) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Cannot remove member' });
      }
    }
  );

  // Scoped Machine API Keys (`kb_live_...`)
  app.get(
    '/api/api-keys',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const listAll = req.auth!.role === UserRole.ADMIN && req.query.all === 'true';
      res.json({
        apiKeys: dbRepo.listApiKeys(listAll ? undefined : req.auth!.sub),
      });
    }
  );

  app.post(
    '/api/api-keys',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const name = sanitizeInput(req.body?.name, 100);
      const rawScopes: unknown[] = Array.isArray(req.body?.scopes) ? req.body.scopes : [];
      const scopes = rawScopes.filter((s): s is ApiKeyScope =>
        typeof s === 'string' && (ALLOWED_API_KEY_SCOPES as string[]).includes(s)
      );
      if (!name || scopes.length === 0) {
        res.status(400).json({ error: 'Key name and at least one valid scope are required' });
        return;
      }

      const adminOnlyScopes: ApiKeyScope[] = ['users:read', 'llm:execute', 'webhooks:trigger'];
      if (
        req.auth!.role !== UserRole.ADMIN &&
        scopes.some((s) => adminOnlyScopes.includes(s))
      ) {
        res.status(403).json({
          error: 'Client accounts can only issue metrics:read and storage:write API keys',
        });
        return;
      }

      const orgId =
        typeof req.body?.organizationId === 'string' && req.body.organizationId
          ? sanitizeInput(req.body.organizationId, 64)
          : null;
      const expiresInDays = Number(req.body?.expiresInDays) || 90;

      const { apiKey, rawKey } = dbRepo.createApiKey({
        name,
        ownerId: req.auth!.sub,
        ownerEmail: req.auth!.email,
        organizationId: orgId,
        scopes,
        expiresInDays,
      });

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'API_KEY_ISSUED',
        category: 'apikeys',
        resource: `/api/api-keys/${apiKey.id}`,
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { keyPrefix: apiKey.keyPrefix, scopesCount: scopes.length },
      });

      res.status(201).json({ apiKey, rawKey });
    }
  );

  app.delete(
    '/api/api-keys/:id',
    requireAuth,
    requireInteractiveSession,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const keyId = String(req.params.id);
      const existing = dbRepo.findApiKeyById(keyId);
      if (!existing) {
        res.status(404).json({ error: 'API key not found' });
        return;
      }
      if (
        !canAccessResource({
          actorRole: req.auth!.role,
          actorId: req.auth!.sub,
          requiredRole: UserRole.CLIENT,
          resourceOwnerId: existing.ownerId,
        })
      ) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const revoked = dbRepo.revokeApiKey(keyId);
      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'API_KEY_REVOKED',
        category: 'apikeys',
        resource: `/api/api-keys/${keyId}`,
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { keyPrefix: existing.keyPrefix },
      });

      res.json({ revoked: Boolean(revoked) });
    }
  );

  // ==========================================================================
  // 10. OBJECT STORAGE ROUTES (S3 / CLOUDFLARE R2 / LOCAL FALLBACK)
  // ==========================================================================
  app.get(
    '/api/storage/files',
    requireAuth,
    requireScope('storage:write'),
    (req: AuthenticatedRequest, res: Response) => {
      const isAdmin = req.auth!.role === UserRole.ADMIN;
      const files = dbRepo.listStoredFiles(isAdmin ? undefined : req.auth!.sub);
      res.json({ files });
    }
  );

  app.post(
    '/api/storage/upload',
    requireAuth,
    requireScope('storage:write'),
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const filename = sanitizeInput(req.body?.filename, 180);
      const mimeType = sanitizeInput(req.body?.mimeType, 80).toLowerCase();
      const scope: 'avatar' | 'attachment' =
        req.body?.scope === 'avatar' ? 'avatar' : 'attachment';
      const rawBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';

      if (!filename || !mimeType || !rawBase64) {
        res.status(400).json({ error: 'filename, mimeType, and dataBase64 are required' });
        return;
      }

      if (
        scope === 'avatar' &&
        !['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)
      ) {
        res.status(400).json({ error: 'Avatar must be PNG, JPEG, or WEBP' });
        return;
      }

      const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
      const buffer = Buffer.from(cleanBase64, 'base64');

      try {
        const uploaded = await storageService.putValidatedObject({
          filename,
          mimeType,
          buffer,
          scope,
        });

        const fileRecord = dbRepo.recordStoredFile({
          ownerId: req.auth!.sub,
          ownerEmail: req.auth!.email,
          scope,
          originalName: uploaded.sanitizedFilename,
          storageKey: uploaded.storageKey,
          mimeType,
          sizeBytes: uploaded.sizeBytes,
          driver: uploaded.driver,
          publicUrl: uploaded.publicUrl,
        });

        let updatedUser = dbRepo.findUserById(req.auth!.sub);
        if (scope === 'avatar') {
          updatedUser = await dbRepo.updateUser(req.auth!.sub, {
            avatarUrl: uploaded.publicUrl,
          });
        }

        dbRepo.appendAuditLog({
          actorId: req.auth!.sub,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'STORAGE_OBJECT_UPLOADED',
          category: 'storage',
          resource: `/api/storage/files/${fileRecord.id}`,
          status: 'success',
          ipAddress: getClientIp(req),
          latencyMs: Date.now() - start,
          metadata: {
            driver: uploaded.driver,
            scope,
            mimeType,
            sizeBytes: uploaded.sizeBytes,
          },
        });

        res.status(201).json({ file: fileRecord, user: updatedUser });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'File upload rejected';
        dbRepo.appendAuditLog({
          actorId: req.auth!.sub,
          actorEmail: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'STORAGE_UPLOAD_REJECTED',
          category: 'security',
          resource: '/api/storage/upload',
          status: 'warning',
          ipAddress: getClientIp(req),
          latencyMs: Date.now() - start,
          metadata: { reason: msg.slice(0, 120) },
        });
        res.status(400).json({ error: msg });
      }
    })
  );

  app.delete(
    '/api/storage/files/:id',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const fileId = String(req.params.id);
      const record = dbRepo.findStoredFileById(fileId);
      if (!record) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (
        !canAccessResource({
          actorRole: req.auth!.role,
          actorId: req.auth!.sub,
          requiredRole: UserRole.CLIENT,
          resourceOwnerId: record.ownerId,
        })
      ) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      await storageService.deleteObject(record.storageKey, record.driver);
      dbRepo.deleteStoredFileRecord(fileId);

      const owner = dbRepo.findUserById(record.ownerId);
      let updatedUser = null;
      if (owner && owner.avatarUrl === record.publicUrl) {
        updatedUser = await dbRepo.updateUser(owner.id, { avatarUrl: null });
      }

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'STORAGE_OBJECT_DELETED',
        category: 'storage',
        resource: `/api/storage/files/${fileId}`,
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { key: record.storageKey, driver: record.driver },
      });

      res.json({ deleted: true, user: updatedUser });
    })
  );

  // ==========================================================================
  // 11. DYNAMIC FEATURE FLAGS & PUBLIC SITE SETTINGS (ADMIN ONLY)
  // ==========================================================================
  app.get('/api/settings', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ settings: dbRepo.getSiteSettings() });
  });

  app.patch(
    '/api/settings',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const supportCandidate =
        req.body?.supportEmail !== undefined
          ? sanitizeInput(req.body.supportEmail, 160).toLowerCase()
          : undefined;
      if (supportCandidate !== undefined && supportCandidate.length > 0 && !isValidEmail(supportCandidate)) {
        res.status(400).json({ error: 'Valid support email is required' });
        return;
      }

      const updated = dbRepo.updateSiteSettings(
        {
          flags: typeof req.body?.flags === 'object' && req.body.flags ? req.body.flags : undefined,
          announcementBanner:
            req.body?.announcementBanner !== undefined
              ? sanitizeInput(req.body.announcementBanner, 280)
              : undefined,
          publicHeadlinePt:
            req.body?.publicHeadlinePt !== undefined
              ? sanitizeInput(req.body.publicHeadlinePt, 200)
              : undefined,
          publicHeadlineEs:
            req.body?.publicHeadlineEs !== undefined
              ? sanitizeInput(req.body.publicHeadlineEs, 200)
              : undefined,
          publicHeadlineEn:
            req.body?.publicHeadlineEn !== undefined
              ? sanitizeInput(req.body.publicHeadlineEn, 200)
              : undefined,
          supportEmail: supportCandidate,
        },
        req.auth!.email
      );

      const revalidation = await dispatchPublicWebRevalidation(
        ['/', '/es', '/en', '/docs'],
        req.auth!.email
      );

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'SITE_SETTINGS_UPDATED',
        category: 'settings',
        resource: '/api/settings',
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: {
          maintenanceMode: updated.flags.maintenanceMode,
          requireAdminMfa: updated.flags.requireAdminMfa,
          webRevalidated: revalidation.webDelivered,
        },
      });

      res.json({
        settings: updated,
        webDelivered: revalidation.webDelivered,
        webStatus: revalidation.webStatus,
      });
    })
  );

  // ==========================================================================
  // 12. AUDIT LOGS, INFRASTRUCTURE, MULTI-LLM, WEBHOOKS & ON-DEMAND REVALIDATION
  // ==========================================================================
  app.get('/api/logs', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const logs = dbRepo.listAuditLogs({ category, search, limit: 100 });
    res.json({ logs });
  });

  app.get(
    '/api/infra/status',
    requireAuth,
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const queueStatus = queueCacheManager.getStatusSummary();
      const storageStats = dbRepo.getStorageStats();
      const status: InfrastructureStatus = {
        database: {
          engine: 'PostgreSQL',
          mode: dbRepo.isNativePostgresConnected()
            ? 'native-pg-pool'
            : 'embedded-transactional-store',
          host: `${env.POSTGRES_HOST}:${env.POSTGRES_PORT}`,
          databaseName: env.POSTGRES_DB,
          poolMax: env.POSTGRES_POOL_MAX,
          connected: true,
        },
        cacheAndQueue: queueStatus,
        storage: {
          driver: storageService.getActiveDriver(),
          bucket: storageService.isS3Configured() ? env.S3_BUCKET : '.data/uploads',
          endpoint: storageService.isS3Configured() ? env.S3_ENDPOINT : 'local-filesystem',
          storedFilesCount: storageStats.count,
          totalBytes: storageStats.totalBytes,
        },
        llm: {
          geminiConfigured:
            Boolean(env.GEMINI_API_KEY) && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
          geminiModel: env.GEMINI_DEFAULT_MODEL,
          openRouterConfigured: Boolean(env.OPENROUTER_API_KEY),
          openRouterModel: env.OPENROUTER_DEFAULT_MODEL,
          llamaConfigured: Boolean(env.LLAMA_API_KEY),
          llamaModel: env.LLAMA_DEFAULT_MODEL,
        },
        mail: {
          provider: env.MAIL_PROVIDER,
          fromAddress: env.MAIL_FROM,
          resendConfigured: Boolean(env.RESEND_API_KEY),
          smtpConfigured: Boolean(env.SMTP_USER && env.SMTP_PASS),
          smtpHost: `${env.SMTP_HOST}:${env.SMTP_PORT}`,
          sentCount: mailService.getSentCount(),
        },
        security: {
          jwtAlgorithm: 'HS256',
          jwtExpiresInSeconds: env.JWT_EXPIRES_IN_SECONDS,
          rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
          rateLimitMaxRequests: env.RATE_LIMIT_MAX_REQUESTS,
          authRateLimitMax: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
          webhookHmacEnabled: true,
          maxUploadSizeBytes: env.MAX_UPLOAD_SIZE_BYTES,
          totpMfaEnabledUsers: dbRepo.countMfaEnabledUsers(),
          oauthGoogleConfigured: isOAuthProviderConfigured('google'),
          oauthGithubConfigured: isOAuthProviderConfigured('github'),
        },
      };

      res.json({
        status,
        recentJobs: queueCacheManager.listJobs().slice(0, 8),
      });
    }
  );

  app.post(
    '/api/infra/queue/job',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const candidateQueue = req.body?.queueName ?? 'audit-sync';
      if (!queueCacheManager.isKnownQueue(candidateQueue)) {
        res.status(400).json({ error: 'Invalid queueName' });
        return;
      }

      const jobName = sanitizeInput(req.body?.name || 'manual-maintenance-job', 80);
      const rawPayload = req.body?.payload;
      let safePayload: Record<string, unknown> = { triggeredBy: req.auth!.email };
      if (rawPayload !== undefined) {
        if (
          typeof rawPayload !== 'object' ||
          rawPayload === null ||
          Array.isArray(rawPayload) ||
          Buffer.byteLength(JSON.stringify(rawPayload), 'utf8') > MAX_QUEUE_PAYLOAD_BYTES
        ) {
          res.status(400).json({
            error: `Job payload must be a JSON object up to ${MAX_QUEUE_PAYLOAD_BYTES} bytes`,
          });
          return;
        }
        safePayload = rawPayload as Record<string, unknown>;
      }

      const job = queueCacheManager.enqueueJob({
        queueName: candidateQueue,
        name: jobName,
        payload: safePayload,
      });

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'BULLMQ_JOB_ENQUEUED',
        category: 'queue',
        resource: `${env.BULLMQ_PREFIX}:${candidateQueue}`,
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { jobId: job.id, jobName },
      });

      res.status(201).json({ job });
    }
  );

  app.post(
    '/api/infra/llm/execute',
    requireAuth,
    requireAdmin,
    requireScope('llm:execute'),
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const provider = (
        ['gemini', 'openrouter', 'llama'].includes(req.body?.provider)
          ? req.body.provider
          : 'gemini'
      ) as LLMProviderId;
      const prompt = sanitizeInput(req.body?.prompt, 1000);
      if (!prompt) {
        res.status(400).json({ error: 'Prompt is required' });
        return;
      }

      const result = await executeLlmPrompt({ provider, prompt });

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: `LLM_INFERENCE_${provider.toUpperCase()}`,
        category: 'llm',
        resource: '/api/infra/llm/execute',
        status: 'success',
        ipAddress: getClientIp(req),
        latencyMs: result.latencyMs,
        metadata: {
          provider: result.provider,
          model: result.model,
          liveApiUsed: result.liveApiUsed,
        },
      });

      res.json({ result });
    })
  );

  app.post(
    '/api/infra/webhook/simulate',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const eventType = sanitizeInput(req.body?.event || 'payment.succeeded', 80);
      const rawPayload = Buffer.from(
        JSON.stringify({
          event: eventType,
          timestamp: new Date().toISOString(),
          actor: req.auth!.email,
        }),
        'utf8'
      );
      const timestampSec = Math.floor(Date.now() / 1000);
      const signature = signWebhookPayload(rawPayload, env.WEBHOOK_SECRET, timestampSec);
      const verification = verifyWebhookSignature(
        rawPayload,
        signature,
        env.WEBHOOK_SECRET,
        timestampSec
      );

      const fileGuardSample = validateFileUpload(
        {
          filename: 'invoice-signed.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 245000,
          magicBytesHex: '255044462d312e37',
        },
        env.MAX_UPLOAD_SIZE_BYTES
      );

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'WEBHOOK_HMAC_VERIFIED',
        category: 'webhook',
        resource: '/api/webhooks/ingest',
        status: verification.valid ? 'success' : 'error',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: {
          event: eventType,
          signaturePrefix: signature.slice(0, 15),
          fileGuardVerified: fileGuardSample.valid,
        },
      });

      res.json({
        verified: verification.valid,
        signature,
        timestampSec,
        fileGuardSample,
      });
    }
  );

  app.post(
    '/api/infra/revalidate',
    requireAuth,
    requireAdmin,
    requireScope('webhooks:trigger'),
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const paths = Array.isArray(req.body?.paths)
        ? req.body.paths.map((p: unknown) => sanitizeInput(p, 120)).filter(Boolean).slice(0, 20)
        : ['/', '/es', '/en', '/docs'];

      const { webDelivered, webStatus } = await dispatchPublicWebRevalidation(
        paths,
        req.auth!.email
      );

      dbRepo.appendAuditLog({
        actorId: req.auth!.sub,
        actorEmail: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'PUBLIC_WEB_CACHE_REVALIDATED',
        category: 'webhook',
        resource: env.REVALIDATE_WEBHOOK_URL || '/api/infra/revalidate',
        status: webDelivered ? 'success' : 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: {
          pathsCount: paths.length,
          webDelivered,
          webStatus,
        },
      });

      res.json({ revalidated: true, webDelivered, webStatus, paths });
    })
  );

  app.post('/api/webhooks/ingest', (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const signature = String(req.headers['x-webhook-signature'] || '');
    const timestampHeader = Number(req.headers['x-webhook-timestamp'] || 0);
    const rawBody = req.rawBody ?? Buffer.alloc(0);

    const check = verifyWebhookSignature(
      rawBody,
      signature,
      env.WEBHOOK_SECRET,
      timestampHeader,
      WEBHOOK_TOLERANCE_SECONDS
    );
    if (!check.valid) {
      dbRepo.appendAuditLog({
        actorId: null,
        actorEmail: 'webhook-caller',
        actorRole: 'external',
        action: 'WEBHOOK_SIGNATURE_REJECTED',
        category: 'webhook',
        resource: '/api/webhooks/ingest',
        status: 'error',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: { reason: check.reason || 'invalid' },
      });
      res.status(401).json({ error: check.reason });
      return;
    }

    if (!webhookReplayGuard.checkAndRemember(`${timestampHeader}:${signature}`)) {
      dbRepo.appendAuditLog({
        actorId: null,
        actorEmail: 'webhook-caller',
        actorRole: 'external',
        action: 'WEBHOOK_REPLAY_BLOCKED',
        category: 'webhook',
        resource: '/api/webhooks/ingest',
        status: 'warning',
        ipAddress: getClientIp(req),
        latencyMs: Date.now() - start,
        metadata: {},
      });
      res.status(409).json({ error: 'Duplicate webhook delivery rejected (replay guard)' });
      return;
    }

    res.json({ received: true });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send('# Kore Base Admin & Core API — Non-Indexable Origin\nUser-agent: *\nDisallow: /\n');
  });

  // ==========================================================================
  // 13. OPTIONAL UNIFIED SAME-ORIGIN ADMIN SPA SERVING (SERVE_ADMIN_STATIC)
  // ==========================================================================
  const adminIndexPath = path.join(env.ADMIN_DIST_DIR, 'index.html');
  if (env.IS_PRODUCTION && env.SERVE_ADMIN_STATIC && fs.existsSync(adminIndexPath)) {
    app.use(
      '/assets',
      express.static(path.join(env.ADMIN_DIST_DIR, 'assets'), {
        immutable: true,
        maxAge: '1y',
        fallthrough: false,
      })
    );
    app.use(
      express.static(env.ADMIN_DIST_DIR, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (req: Request, res: Response) => {
      const normalized = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
      if (!VALID_ADMIN_SPA_PATHS.has(normalized)) {
        res.status(404).type('html').send(renderNotFoundHtml(req.path));
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(adminIndexPath);
    });
  } else {
    app.use((_req: Request, res: Response) => {
      res.status(404).json({
        error: 'Not found. Core API is running in headless mode; use /api/* or /healthz.',
      });
    });
  }

  // ==========================================================================
  // 14. GLOBAL ERROR HANDLER
  // ==========================================================================
  app.use(
    (err: unknown, req: AuthenticatedRequest, res: Response, _next: NextFunction): void => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'type' in err &&
        (err as { type?: string }).type === 'entity.too.large'
      ) {
        res.status(413).json({ error: 'Request payload too large', requestId: req.requestId });
        return;
      }
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Malformed JSON body', requestId: req.requestId });
        return;
      }

      console.error(
        JSON.stringify({
          level: 'error',
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          message: err instanceof Error ? err.message : String(err),
          timestamp: new Date().toISOString(),
        })
      );

      if (res.headersSent) return;
      res.status(500).json({
        error: 'Internal server error',
        requestId: req.requestId,
      });
    }
  );

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(
      JSON.stringify({
        level: 'info',
        service: '@kore-base/api',
        msg: 'Core API listening',
        url: `http://0.0.0.0:${env.PORT}`,
        env: env.NODE_ENV,
        serveAdminStatic:
          env.IS_PRODUCTION && env.SERVE_ADMIN_STATIC && fs.existsSync(adminIndexPath),
        timestamp: new Date().toISOString(),
      })
    );
  });

  const shutdown = (signal: string) => {
    console.log(JSON.stringify({ level: 'info', msg: `Received ${signal}, shutting down API...` }));
    dbRepo.flushSync();
    server.close(() => {
      dbRepo.flushSync();
      void Promise.all([pgDriver.close(), queueCacheManager.shutdown()]).finally(() => {
        process.exit(0);
      });
    });
    setTimeout(() => {
      dbRepo.flushSync();
      process.exit(1);
    }, 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[boot] Fatal Core API startup error:', err);
  process.exit(1);
});
