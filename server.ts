import express, { Request, Response, NextFunction, RequestHandler } from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './src/server/config/env';
import {
  signJwt,
  verifyJwt,
  sanitizeInput,
  generateRecoveryToken,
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
} from './src/server/security/crypto-shield';
import { dbRepo } from './src/server/db/repository';
import { queueCacheManager } from './src/server/infra/queue-cache';
import { executeLlmPrompt } from './src/server/services/llm-gateway';
import { mailService } from './src/server/services/mail-service';
import {
  resolvePublicRoute,
  injectLocalizedSeoIntoHtml,
  renderRobotsTxt,
  renderSitemapXml,
  renderLlmsTxt,
  renderLlmsFullTxt,
  renderDocsHtml,
  renderNotFoundHtml,
} from './src/server/seo/seo-geo';
import {
  UserRole,
  UserStatus,
  Locale,
  InfrastructureStatus,
  LLMProviderId,
} from './src/shared/types';

interface AuthenticatedRequest extends Request {
  auth?: JwtClaims;
  authViaCookie?: boolean;
  rawBody?: Buffer;
  requestId?: string;
}

const SESSION_COOKIE_NAME = 'kore_session';
const WEBHOOK_TOLERANCE_SECONDS = 300;
const MAX_QUEUE_PAYLOAD_BYTES = 8192;

const globalRateLimiter = new RateLimiter(env.RATE_LIMIT_WINDOW_MS, env.RATE_LIMIT_MAX_REQUESTS);
const authRateLimiter = new RateLimiter(env.RATE_LIMIT_WINDOW_MS, env.AUTH_RATE_LIMIT_MAX_REQUESTS);
const authIdentityLimiter = new RateLimiter(
  env.AUTH_IDENTITY_WINDOW_MS,
  env.AUTH_IDENTITY_MAX_ATTEMPTS
);
const webhookReplayGuard = new ReplayGuard(WEBHOOK_TOLERANCE_SECONDS * 1000);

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
  res.setHeader('Set-Cookie', parts.join('; '));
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
  res.setHeader('Set-Cookie', parts.join('; '));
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

async function startServer() {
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
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          "connect-src 'self'",
          "manifest-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "frame-ancestors 'self'",
          "form-action 'self'",
        ].join('; ')
      );
    } else {
      // Allow Vite HMR preamble and WebSocket only during local development
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          "connect-src 'self' ws: wss:",
          "manifest-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "frame-ancestors 'self'",
          "form-action 'self'",
        ].join('; ')
      );
    }

    next();
  });

  app.use(compression());

  // ==========================================================================
  // 2. LIVENESS / READINESS PROBE
  // ==========================================================================
  const healthHandler = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.json({
      status: 'ok',
      service: 'kore-base',
      env: env.NODE_ENV,
      uptimeSec: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };
  app.get('/healthz', healthHandler);
  app.get('/api/health', healthHandler);

  // Preserve exact raw bytes for HMAC webhook signature verification while keeping JSON limit tight
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = Buffer.from(buf);
      },
    })
  );

  // ==========================================================================
  // 3. API ROBOTS TAG, CACHE-CONTROL, STRICT CORS & RATE LIMITING
  // ==========================================================================
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Cache-Control', 'no-store');

    const origin = req.headers.origin;
    const isWebhookRoute = req.path === '/webhooks/ingest';
    if (typeof origin === 'string' && origin.length > 0 && !isWebhookRoute) {
      if (!isOriginAllowed(origin, req)) {
        res.status(403).json({ error: 'Origin not allowed by CORS policy' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Requested-With, X-Request-Id'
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
  // 4. JWT AUTHENTICATION (BEARER + HTTPONLY COOKIE + REVOCATION) & RBAC
  // ==========================================================================
  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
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

    // Defence-in-depth CSRF check when authenticating state-changing requests via cookie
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

    req.authViaCookie = viaCookie;
    req.auth = {
      ...claims,
      role: storedUser.role,
      email: storedUser.email,
      tv: storedUser.tokenVersion ?? 0,
    };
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

  // ==========================================================================
  // 5. AUTHENTICATION, LOGOUT & PASSWORD RECOVERY ROUTES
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

      // Uniform failure response prevents e-mail and suspension enumeration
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

      authIdentityLimiter.reset(`login:${email}`);
      const verifiedUser = dbRepo.recordSuccessfulLogin(stored.id)!;
      const token = signJwt(
        {
          sub: verifiedUser.id,
          email: verifiedUser.email,
          role: verifiedUser.role,
          tv: stored.tokenVersion ?? 0,
        },
        env.JWT_SECRET,
        env.JWT_EXPIRES_IN_SECONDS
      );

      setSessionCookie(res, token);
      invalidateDashboardCache();
      dbRepo.appendAuditLog({
        actorId: verifiedUser.id,
        actorEmail: verifiedUser.email,
        actorRole: verifiedUser.role,
        action: 'AUTH_LOGIN_SUCCESS',
        category: 'auth',
        resource: '/api/auth/login',
        status: 'success',
        ipAddress: ip,
        latencyMs: Date.now() - start,
        metadata: { role: verifiedUser.role },
      });

      res.json({ token, user: verifiedUser });
    })
  );

  app.post(
    '/api/auth/register',
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const start = Date.now();
      const ip = getClientIp(req);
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
        // Self-registered accounts always start with CLIENT role to prevent privilege escalation
        const user = await dbRepo.createUser({
          name,
          email,
          passwordPlain: password,
          role: UserRole.CLIENT,
          status: UserStatus.ACTIVE,
          locale,
          department,
        });

        const token = signJwt(
          { sub: user.id, email: user.email, role: user.role, tv: 0 },
          env.JWT_SECRET,
          env.JWT_EXPIRES_IN_SECONDS
        );

        setSessionCookie(res, token);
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

        res.status(201).json({ token, user });
      } catch {
        res
          .status(400)
          .json({ error: 'Unable to complete registration with the provided details' });
      }
    })
  );

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    dbRepo.revokeSessions(req.auth!.sub);
    clearSessionCookie(res);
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
      metadata: {},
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

      // Dispatch asynchronously so response timing never leaks account existence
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
        // Strictly gated: never returned in production or when AUTH_DEV_TOKEN_PREVIEW=false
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
    res.json({ user });
  });

  // ==========================================================================
  // 6. DASHBOARD METRICS (BOUNDED CACHE KEYS — ACCESSIBLE TO ADMIN & CLIENT)
  // ==========================================================================
  app.get('/api/dashboard/metrics', requireAuth, (req: AuthenticatedRequest, res: Response) => {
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
  });

  // ==========================================================================
  // 7. USER MANAGEMENT CRUD (STRICTLY ADMIN ONLY + LAST-ADMIN PROTECTION)
  // ==========================================================================
  app.get('/api/users', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ users: dbRepo.listUsers() });
  });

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

      // Prevent self-demotion / self-suspension and removing the last active administrator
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
  // 8. SELF PROFILE ROUTES (ADMIN & CLIENT — ISOLATED TO OWN ACCOUNT)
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

  // ==========================================================================
  // 9. SYSTEM AUDIT LOGS & INFRASTRUCTURE / LLM / QUEUE / WEBHOOK ROUTES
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
      const status: InfrastructureStatus = {
        database: {
          engine: 'PostgreSQL',
          mode: env.POSTGRES_ENABLED ? 'native-pg-pool' : 'embedded-transactional-store',
          host: `${env.POSTGRES_HOST}:${env.POSTGRES_PORT}`,
          databaseName: env.POSTGRES_DB,
          poolMax: env.POSTGRES_POOL_MAX,
          connected: true,
        },
        cacheAndQueue: queueStatus,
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

  // Public Webhook receiver endpoint protected by raw-body HMAC-SHA256 + anti-replay guard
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

  // Explicit 404 JSON for unknown /api/* endpoints (eliminates API soft-404s)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // ==========================================================================
  // 10. SEO & GEO ENDPOINTS (/robots.txt, /sitemap.xml, /llms*.txt, /docs)
  // ==========================================================================
  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderRobotsTxt(env.APP_URL, env.AI_CRAWLERS_POLICY));
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderSitemapXml(env.APP_URL));
  });

  app.get('/llms.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderLlmsTxt(env.APP_URL));
  });

  app.get('/llms-full.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderLlmsFullTxt(env.APP_URL));
  });

  app.get('/docs', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.send(renderDocsHtml(env.APP_URL));
  });

  // ==========================================================================
  // 11. STATIC ASSETS, VITE DEV MIDDLEWARE & PRE-RENDERED PUBLIC HTML ROUTES
  // ==========================================================================
  if (!env.IS_PRODUCTION) {
    // Dynamic import so `vite` devDependency is never required in production runtime
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    const devTemplatePath = path.join(process.cwd(), 'index.html');
    app.get('*', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const langQuery = typeof req.query.lang === 'string' ? req.query.lang : undefined;
        const match = resolvePublicRoute(req.path, langQuery);
        if (!match.valid) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          res.status(404).type('html').send(renderNotFoundHtml(req.path));
          return;
        }
        const rawHtml = fs.readFileSync(devTemplatePath, 'utf8');
        const localizedHtml = injectLocalizedSeoIntoHtml(rawHtml, match.locale, env.APP_URL);
        const transformed = await vite.transformIndexHtml(req.originalUrl, localizedHtml);
        res.setHeader('Cache-Control', 'no-cache');
        res.status(200).type('html').send(transformed);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      throw new Error(
        `[server] Missing production client build at ${indexHtmlPath}. Run "npm run build" first.`
      );
    }
    const indexTemplate = fs.readFileSync(indexHtmlPath, 'utf8');

    // Hashed Vite assets can be cached forever; other public files get short cache
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        immutable: true,
        maxAge: '1y',
        fallthrough: false,
      })
    );
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1h',
      })
    );

    app.get('*', (req: Request, res: Response) => {
      const langQuery = typeof req.query.lang === 'string' ? req.query.lang : undefined;
      const match = resolvePublicRoute(req.path, langQuery);
      if (!match.valid) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.status(404).type('html').send(renderNotFoundHtml(req.path));
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res
        .status(200)
        .type('html')
        .send(injectLocalizedSeoIntoHtml(indexTemplate, match.locale, env.APP_URL));
    });
  }

  // ==========================================================================
  // 12. GLOBAL ERROR HANDLER (NO INTERNAL STACK LEAKAGE)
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
        msg: 'Kore Base listening',
        url: `http://0.0.0.0:${env.PORT}`,
        env: env.NODE_ENV,
        timestamp: new Date().toISOString(),
      })
    );
  });

  // Graceful shutdown: stop accepting connections and flush atomic store
  const shutdown = (signal: string) => {
    console.log(JSON.stringify({ level: 'info', msg: `Received ${signal}, shutting down...` }));
    dbRepo.flushSync();
    server.close(() => {
      dbRepo.flushSync();
      process.exit(0);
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
  console.error('[boot] Fatal startup error:', err);
  process.exit(1);
});
