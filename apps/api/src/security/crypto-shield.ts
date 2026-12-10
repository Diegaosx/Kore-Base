import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { UserRole } from '@kore-base/shared';

const scryptAsync = promisify(crypto.scrypt) as (
  password: crypto.BinaryLike,
  salt: crypto.BinaryLike,
  keylen: number,
  options: crypto.ScryptOptions
) => Promise<Buffer>;

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  /** Token version: bumped on password change/reset, role change or suspension to revoke sessions. */
  tv: number;
  /** Optional device session identifier (`ses_...`) enabling per-device session revocation. */
  sid?: string;
  iat: number;
  exp: number;
  iss: string;
}

const JWT_ISSUER = 'kore-base-platform';

/** Hard cap to stop CPU-exhaustion attacks through huge passwords fed into scrypt. */
export const PASSWORD_MAX_LENGTH = 128;

/** Explicit scrypt cost parameters (N=2^14, r=8, p=1 ~ OWASP minimum, ~16 MiB memory). */
const SCRYPT_PARAMS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SCRYPT_KEYLEN = 64;

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

/**
 * Hashes a plaintext password with scrypt (async, non-blocking for the event loop).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * Synchronous variant reserved for one-off boot tasks (seed/bootstrap). Never use it inside request handlers.
 */
export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS).toString('hex');
  return `scrypt$${salt}$${derivedKey}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using constant-time comparison.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (typeof password !== 'string' || password.length === 0 || password.length > PASSWORD_MAX_LENGTH) {
    return false;
  }
  const parts = (storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  const originalBuffer = Buffer.from(originalHex, 'hex');
  const derivedBuffer = await scryptAsync(password, salt, originalBuffer.length || SCRYPT_KEYLEN, SCRYPT_PARAMS);
  if (derivedBuffer.length !== originalBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuffer, originalBuffer);
}

/** Pre-computed hash used to equalise response timing when the e-mail does not exist (anti-enumeration). */
const DUMMY_PASSWORD_HASH = hashPasswordSync(crypto.randomBytes(16).toString('hex'));

/**
 * Burns the same scrypt cost as a real verification. Always resolves to `false`.
 */
export async function verifyAgainstDummyHash(password: string): Promise<false> {
  await verifyPassword(password || 'x', DUMMY_PASSWORD_HASH);
  return false;
}

/**
 * Password policy: length bounds plus at least one letter and one digit.
 * Returns `null` when valid or a stable error code otherwise.
 */
export function validatePasswordPolicy(
  password: unknown,
  minLength: number
): null | 'PASSWORD_REQUIRED' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG' | 'PASSWORD_TOO_WEAK' {
  if (typeof password !== 'string' || password.length === 0) return 'PASSWORD_REQUIRED';
  if (password.length < minLength) return 'PASSWORD_TOO_SHORT';
  if (password.length > PASSWORD_MAX_LENGTH) return 'PASSWORD_TOO_LONG';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'PASSWORD_TOO_WEAK';
  return null;
}

export function passwordPolicyMessage(minLength: number): string {
  return `Password must have ${minLength}-${PASSWORD_MAX_LENGTH} characters, including at least one letter and one number`;
}

/**
 * Pragmatic RFC 5322 subset validator (single @, no spaces, dotted domain, max 160 chars).
 */
export function isValidEmail(email: string): boolean {
  return (
    typeof email === 'string' &&
    email.length <= 160 &&
    /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/.test(email)
  );
}

/**
 * Escapes HTML special characters for safe interpolation into HTML templates (e.g. e-mails).
 */
export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Masks an e-mail for logs (LGPD/GDPR data minimisation): "joao.silva@acme.com" -> "jo***@acme.com".
 */
export function maskEmail(email: string): string {
  const [local, domain] = String(email).split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Signs an RFC 7519 HS256 JWT token using HMAC-SHA256.
 */
export function signJwt(
  payload: { sub: string; email: string; role: UserRole; tv?: number; sid?: string },
  secret: string,
  expiresInSeconds = 8 * 3600
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const fullPayload: JwtClaims = {
    sub: payload.sub,
    email: payload.email,
    role: payload.role,
    tv: payload.tv ?? 0,
    ...(payload.sid ? { sid: payload.sid } : {}),
    iat: nowSec,
    exp: nowSec + expiresInSeconds,
    iss: JWT_ISSUER,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signature = crypto.createHmac('sha256', secret).update(signingInput).digest();

  return `${signingInput}.${base64UrlEncode(signature)}`;
}

/**
 * Verifies an HS256 JWT token, checking signature integrity, issuer, and expiration.
 */
export function verifyJwt(token: string, secret: string): JwtClaims | null {
  if (!token || typeof token !== 'string' || token.length > 4096) return null;
  const segments = token.split('.');
  if (segments.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSignature] = segments;
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();

  const actualSig = base64UrlDecode(encodedSignature);
  if (expectedSig.length !== actualSig.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) {
    return null;
  }

  try {
    const header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8'));
    if (header.alg !== 'HS256') return null;

    const claims = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8')) as JwtClaims;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
      return null;
    }
    if (claims.iss !== JWT_ISSUER) {
      return null;
    }
    if (typeof claims.tv !== 'number') {
      claims.tv = 0;
    }
    return claims;
  } catch {
    return null;
  }
}

/**
 * Generates a high-entropy password recovery token and its SHA-256 storage digest.
 */
export function generateRecoveryToken(): { rawToken: string; tokenHash: string } {
  return generatePrefixedToken('kr');
}

/**
 * Generates a high-entropy one-time token (`kr_` recovery, `ev_` email verification, `ml_` magic link)
 * and its SHA-256 storage digest.
 */
export function generatePrefixedToken(prefix: 'kr' | 'ev' | 'ml' | 'rt' | 'oi'): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = `${prefix}_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
}

/**
 * Generates a scoped machine API key (`kb_live_<48hex>`), its safe display prefix, and SHA-256 hash.
 */
export function generateScopedApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const secretPart = crypto.randomBytes(24).toString('hex');
  const rawKey = `kb_live_${secretPart}`;
  const keyPrefix = `${rawKey.slice(0, 16)}...`;
  const keyHash = hashToken(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

/**
 * Extracts a concise, safe device label from a raw User-Agent header.
 */
export function parseDeviceLabel(userAgent: string | undefined): string {
  const ua = String(userAgent || '').slice(0, 280);
  if (!ua) return 'API / CLI Client';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : ua.includes('Safari/')
          ? 'Safari'
          : 'Client';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
      ? 'macOS'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : ua.includes('Linux')
            ? 'Linux'
            : 'OS';
  return `${browser} · ${os}`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

// ============================================================================
// AES-256-GCM ENCRYPTION AT REST (FOR TOTP 2FA SECRETS)
// ============================================================================
function deriveAtRestKey(masterSecret: string): Buffer {
  return crypto.createHash('sha256').update(`kore-at-rest-v1:${masterSecret}`).digest();
}

export function encryptSecretAtRest(plaintext: string, masterSecret: string): string {
  const key = deriveAtRestKey(masterSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `gcm$${iv.toString('hex')}$${tag.toString('hex')}$${encrypted.toString('hex')}`;
}

export function decryptSecretAtRest(encoded: string, masterSecret: string): string | null {
  if (!encoded || typeof encoded !== 'string') return null;
  const parts = encoded.split('$');
  if (parts.length !== 4 || parts[0] !== 'gcm') return null;
  try {
    const [, ivHex, tagHex, cipherHex] = parts;
    const key = deriveAtRestKey(masterSecret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

// ============================================================================
// RFC 4648 BASE32 & RFC 6238 TOTP (GOOGLE AUTHENTICATOR / AUTHY / 1PASSWORD)
// ============================================================================
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = String(input || '')
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/[\s-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error('Invalid Base32 character');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountEmail: string;
  secretBase32: string;
}): string {
  const label = `${encodeURIComponent(params.issuer)}:${encodeURIComponent(params.accountEmail)}`;
  const query = new URLSearchParams({
    secret: params.secretBase32,
    issuer: params.issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

export function computeTotpCode(secretBase32: string, step: number, digits = 6): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

/**
 * Verifies a 6-digit TOTP code with ±1 step tolerance and anti-replay tracking via `lastUsedStep`.
 */
export function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  nowMs = Date.now(),
  lastUsedStep?: number | null
): { valid: boolean; matchedStep?: number } {
  const normalized = String(candidateCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false };
  }
  const currentStep = Math.floor(nowMs / 1000 / 30);
  const candidateBuf = Buffer.from(normalized, 'utf8');

  for (const offset of [0, -1, 1]) {
    const step = currentStep + offset;
    if (typeof lastUsedStep === 'number' && step <= lastUsedStep) {
      continue;
    }
    const expectedBuf = Buffer.from(computeTotpCode(secretBase32, step), 'utf8');
    if (
      expectedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false };
}

const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeBackupCode(code: string): string {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function generateBackupCodes(count = 8): { rawCodes: string[]; codeHashes: string[] } {
  const rawCodes: string[] = [];
  const codeHashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let chars = '';
    for (let j = 0; j < 8; j++) {
      chars += BACKUP_CODE_ALPHABET[bytes[j] % BACKUP_CODE_ALPHABET.length];
    }
    const formatted = `${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
    rawCodes.push(formatted);
    codeHashes.push(hashToken(`backup:${chars}`));
  }
  return { rawCodes, codeHashes };
}

export function hashBackupCode(code: string): string {
  return hashToken(`backup:${normalizeBackupCode(code)}`);
}

// ============================================================================
// PURPOSE-SCOPED SIGNED TOKENS (MFA CHALLENGE, OAUTH STATE, OAUTH HANDOFF) & PKCE
// ============================================================================
export type TokenPurpose = 'mfa_challenge' | 'oauth_state' | 'oauth_handoff';

export function signPurposeToken<T extends Record<string, unknown>>(
  purpose: TokenPurpose,
  data: T,
  secret: string,
  expiresInSeconds: number
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'KORE_PT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...data,
      purpose,
      iat: nowSec,
      exp: nowSec + expiresInSeconds,
      jti: crypto.randomBytes(12).toString('hex'),
    })
  );
  const signingInput = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifyPurposeToken<T extends Record<string, unknown>>(
  token: string,
  expectedPurpose: TokenPurpose,
  secret: string
): (T & { jti: string; exp: number }) | null {
  if (!token || typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, b, s] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(`${h}.${b}`).digest();
  const actualSig = base64UrlDecode(s);
  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(b).toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.purpose !== expectedPurpose || typeof parsed.exp !== 'number' || parsed.exp <= nowSec) {
      return null;
    }
    return parsed as T & { jti: string; exp: number };
  } catch {
    return null;
  }
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

/**
 * Generates a random password that satisfies the policy (used when an admin omits the password).
 */
export function generateStrongPassword(length = 20): string {
  const base = crypto.randomBytes(length).toString('base64url').slice(0, length - 2);
  return `${base}a7`;
}

/**
 * Signs and verifies webhook payloads with HMAC-SHA256 and replay window tolerance.
 */
export function signWebhookPayload(payload: string | Buffer, secret: string, timestampSec: number): string {
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.`)
    .update(payload)
    .digest('hex');
  return `v1=${digest}`;
}

export function verifyWebhookSignature(
  payload: string | Buffer,
  signatureHeader: string,
  secret: string,
  timestampSec: number,
  toleranceSeconds = 300
): { valid: boolean; reason?: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestampSec) || Math.abs(nowSec - timestampSec) > toleranceSeconds) {
    return { valid: false, reason: 'Webhook timestamp outside replay tolerance window' };
  }

  const expected = signWebhookPayload(payload, secret, timestampSec);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signatureHeader || '', 'utf8');

  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature' };
  }

  return { valid: true };
}

/**
 * Remembers webhook signatures already processed inside the tolerance window (anti-replay).
 */
export class ReplayGuard {
  private seen = new Map<string, number>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 10000
  ) {}

  /** Returns `true` the first time a key is seen, `false` for replays. */
  public checkAndRemember(key: string, nowMs = Date.now()): boolean {
    for (const [k, expiresAt] of this.seen) {
      if (expiresAt > nowMs) break;
      this.seen.delete(k);
    }
    if (this.seen.has(key)) return false;
    if (this.seen.size >= this.maxEntries) {
      const oldest = this.seen.keys().next().value;
      if (oldest !== undefined) this.seen.delete(oldest);
    }
    this.seen.set(key, nowMs + this.ttlMs);
    return true;
  }
}

/**
 * Normalises free-text input: strips script blocks, angle brackets and NUL bytes, trims and truncates.
 * NOTE: this is defence-in-depth only. React already escapes output; always encode on output too.
 */
export function sanitizeInput(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/[<>]/g, '')
    .replace(/\0/g, '')
    .trim()
    .slice(0, maxLength);
}

export interface FileValidationInput {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  magicBytesHex?: string;
}

const ALLOWED_FILE_TYPES: Record<string, { extensions: string[]; magicPrefixes: string[] }> = {
  'image/png': { extensions: ['.png'], magicPrefixes: ['89504e47'] },
  'image/jpeg': { extensions: ['.jpg', '.jpeg'], magicPrefixes: ['ffd8ff'] },
  'image/webp': { extensions: ['.webp'], magicPrefixes: ['52494646'] },
  'application/pdf': { extensions: ['.pdf'], magicPrefixes: ['25504446'] },
  'text/csv': { extensions: ['.csv'], magicPrefixes: [] },
};

/**
 * Validates file uploads against path traversal, size limits, MIME allowlists, and magic bytes.
 * Magic bytes are mandatory for binary types.
 */
export function validateFileUpload(
  file: FileValidationInput,
  maxBytes = 5 * 1024 * 1024
): { valid: boolean; sanitizedFilename: string; reason?: string } {
  if (!file.filename || file.filename.includes('..') || /[\\/\0]/.test(file.filename)) {
    return { valid: false, sanitizedFilename: '', reason: 'Path traversal or invalid filename' };
  }

  if (file.sizeBytes <= 0 || file.sizeBytes > maxBytes) {
    return { valid: false, sanitizedFilename: '', reason: 'File size exceeds maximum policy' };
  }

  const rule = ALLOWED_FILE_TYPES[file.mimeType];
  if (!rule) {
    return { valid: false, sanitizedFilename: '', reason: 'MIME type not permitted by policy' };
  }

  const lowerName = file.filename.toLowerCase();
  const hasAllowedExt = rule.extensions.some((ext) => lowerName.endsWith(ext));
  if (!hasAllowedExt) {
    return { valid: false, sanitizedFilename: '', reason: 'Extension does not match MIME type' };
  }

  if (rule.magicPrefixes.length > 0) {
    if (!file.magicBytesHex) {
      return { valid: false, sanitizedFilename: '', reason: 'Binary magic bytes are required' };
    }
    const cleanHex = file.magicBytesHex.toLowerCase().replace(/[^0-9a-f]/g, '');
    const matchesMagic = rule.magicPrefixes.some((prefix) => cleanHex.startsWith(prefix));
    if (!matchesMagic) {
      return { valid: false, sanitizedFilename: '', reason: 'Binary magic bytes mismatch' };
    }
  }

  const sanitizedFilename = file.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  return { valid: true, sanitizedFilename };
}

/**
 * Role-Based Access Control (RBAC) policy evaluator.
 * - ADMIN can access and mutate all resources.
 * - CLIENT can only access resources where requiredRole is CLIENT and (if resourceOwnerId is provided) they are the owner.
 */
export function canAccessResource(params: {
  actorRole: UserRole;
  actorId: string;
  requiredRole: UserRole;
  resourceOwnerId?: string;
}): boolean {
  const { actorRole, actorId, requiredRole, resourceOwnerId } = params;
  if (actorRole === UserRole.ADMIN) {
    return true;
  }
  if (requiredRole === UserRole.ADMIN) {
    return false;
  }
  if (resourceOwnerId !== undefined && resourceOwnerId !== actorId) {
    return false;
  }
  return true;
}

/**
 * Sliding-window Rate Limiter for API and authentication endpoints.
 * Memory-bounded: expired buckets are swept periodically and the key space is capped.
 */
export class RateLimiter {
  private buckets = new Map<string, number[]>();
  private lastSweep = 0;

  constructor(
    private readonly windowMs: number,
    private readonly maxRequests: number,
    private readonly maxKeys = 50000
  ) {}

  private sweep(nowMs: number): void {
    if (nowMs - this.lastSweep < this.windowMs) return;
    this.lastSweep = nowMs;
    const cutoff = nowMs - this.windowMs;
    for (const [key, timestamps] of this.buckets) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
        this.buckets.delete(key);
      }
    }
  }

  public consume(key: string, nowMs = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    this.sweep(nowMs);
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(key) || [];
    const activeTimestamps = existing.filter((ts) => ts > cutoff);

    if (activeTimestamps.length >= this.maxRequests) {
      const oldest = activeTimestamps[0] || nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.buckets.set(key, activeTimestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    if (!this.buckets.has(key) && this.buckets.size >= this.maxKeys) {
      // Evict the oldest inserted key to keep memory bounded under key-flooding attacks.
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }

    activeTimestamps.push(nowMs);
    this.buckets.set(key, activeTimestamps);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - activeTimestamps.length),
      retryAfterSeconds: 0,
    };
  }

  /** Clears a key (e.g. after a successful login). */
  public reset(key: string): void {
    this.buckets.delete(key);
  }

  public get size(): number {
    return this.buckets.size;
  }
}
