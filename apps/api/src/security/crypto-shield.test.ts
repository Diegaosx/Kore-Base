import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  hashPasswordSync,
  verifyPassword,
  verifyAgainstDummyHash,
  validatePasswordPolicy,
  isValidEmail,
  escapeHtml,
  maskEmail,
  signJwt,
  verifyJwt,
  signWebhookPayload,
  verifyWebhookSignature,
  ReplayGuard,
  sanitizeInput,
  validateFileUpload,
  canAccessResource,
  RateLimiter,
  generateRecoveryToken,
  generatePrefixedToken,
  generateStrongPassword,
  hashToken,
  PASSWORD_MAX_LENGTH,
  encryptSecretAtRest,
  decryptSecretAtRest,
  generateTotpSecret,
  computeTotpCode,
  verifyTotpCode,
  buildOtpAuthUri,
  generateBackupCodes,
  hashBackupCode,
  signPurposeToken,
  verifyPurposeToken,
  generatePkcePair,
  generateScopedApiKey,
  parseDeviceLabel,
} from './crypto-shield';
import { UserRole } from '@kore-base/shared';

test('async scrypt password hashing, max-length DoS cap, and constant-time verification', async () => {
  const hash = await hashPassword('StrongPass!2026');
  assert.equal(hash.startsWith('scrypt$'), true);
  assert.equal(await verifyPassword('StrongPass!2026', hash), true);
  assert.equal(await verifyPassword('WrongPass!2026', hash), false);

  // Sync boot helper remains interoperable with async verifier
  const syncHash = hashPasswordSync('BootAdmin2026');
  assert.equal(await verifyPassword('BootAdmin2026', syncHash), true);

  // Rejects oversized passwords (> PASSWORD_MAX_LENGTH) immediately to prevent CPU exhaustion
  const huge = 'A'.repeat(PASSWORD_MAX_LENGTH + 1) + '1';
  assert.equal(await verifyPassword(huge, hash), false);

  // Dummy verification always returns false
  assert.equal(await verifyAgainstDummyHash('anything123'), false);
});

test('password policy and email / HTML / LGPD helpers', () => {
  assert.equal(validatePasswordPolicy('', 10), 'PASSWORD_REQUIRED');
  assert.equal(validatePasswordPolicy('Short1a', 10), 'PASSWORD_TOO_SHORT');
  assert.equal(validatePasswordPolicy('A'.repeat(PASSWORD_MAX_LENGTH + 1), 10), 'PASSWORD_TOO_LONG');
  assert.equal(validatePasswordPolicy('onlyletterslongenough', 10), 'PASSWORD_TOO_WEAK');
  assert.equal(validatePasswordPolicy('123456789012', 10), 'PASSWORD_TOO_WEAK');
  assert.equal(validatePasswordPolicy('ValidPass2026', 10), null);
  assert.equal(validatePasswordPolicy(generateStrongPassword(), 10), null);

  assert.equal(isValidEmail('admin@kore.dev'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('bad"@kore.dev'), false);

  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(maskEmail('rafael.araujo@kore.dev'), 'ra***@kore.dev');
});

test('JWT HS256 signing, verification, tokenVersion claim, and tamper rejection', () => {
  const secret = 'unit-test-jwt-secret-key-with-high-entropy-2026';
  const token = signJwt(
    { sub: 'usr_1', email: 'admin@kore.dev', role: UserRole.ADMIN, tv: 3 },
    secret,
    3600
  );

  const claims = verifyJwt(token, secret);
  assert.notEqual(claims, null);
  assert.equal(claims?.sub, 'usr_1');
  assert.equal(claims?.role, UserRole.ADMIN);
  assert.equal(claims?.tv, 3);

  // Tampered secret fails
  assert.equal(verifyJwt(token, 'wrong-secret'), null);

  // Expired token fails
  const expiredToken = signJwt(
    { sub: 'usr_1', email: 'admin@kore.dev', role: UserRole.ADMIN },
    secret,
    -10
  );
  assert.equal(verifyJwt(expiredToken, secret), null);
});

test('Webhook HMAC-SHA256 raw-buffer signature and anti-replay guard', () => {
  const secret = 'whsec_test_secret_with_at_least_32_chars_entropy';
  const rawBuffer = Buffer.from(JSON.stringify({ event: 'user.created', id: 'usr_99' }), 'utf8');
  const nowSec = Math.floor(Date.now() / 1000);

  const signature = signWebhookPayload(rawBuffer, secret, nowSec);
  const validResult = verifyWebhookSignature(rawBuffer, signature, secret, nowSec, 300);
  assert.equal(validResult.valid, true);

  // Replay guard blocks identical signature reuse within window
  const replayGuard = new ReplayGuard(300_000);
  assert.equal(replayGuard.checkAndRemember(`${nowSec}:${signature}`, 1_000), true);
  assert.equal(replayGuard.checkAndRemember(`${nowSec}:${signature}`, 2_000), false);
  assert.equal(replayGuard.checkAndRemember(`${nowSec}:${signature}`, 305_000), true);

  // Replay outside timestamp window fails
  const replayResult = verifyWebhookSignature(rawBuffer, signature, secret, nowSec - 600, 300);
  assert.equal(replayResult.valid, false);

  // Tampered payload fails
  const tamperedResult = verifyWebhookSignature(
    Buffer.from(JSON.stringify({ event: 'user.deleted', id: 'usr_99' }), 'utf8'),
    signature,
    secret,
    nowSec,
    300
  );
  assert.equal(tamperedResult.valid, false);
});

test('RBAC policy enforces strict separation between Admin and Client roles', () => {
  assert.equal(
    canAccessResource({
      actorRole: UserRole.ADMIN,
      actorId: 'admin_1',
      requiredRole: UserRole.ADMIN,
      resourceOwnerId: 'client_2',
    }),
    true
  );

  assert.equal(
    canAccessResource({
      actorRole: UserRole.CLIENT,
      actorId: 'client_1',
      requiredRole: UserRole.ADMIN,
    }),
    false
  );

  assert.equal(
    canAccessResource({
      actorRole: UserRole.CLIENT,
      actorId: 'client_1',
      requiredRole: UserRole.CLIENT,
      resourceOwnerId: 'client_1',
    }),
    true
  );
  assert.equal(
    canAccessResource({
      actorRole: UserRole.CLIENT,
      actorId: 'client_1',
      requiredRole: UserRole.CLIENT,
      resourceOwnerId: 'client_2',
    }),
    false
  );
});

test('File upload validation blocks path traversal, missing/spoofed magic bytes, and bad MIME', () => {
  const validPng = validateFileUpload({
    filename: 'report-2026.png',
    mimeType: 'image/png',
    sizeBytes: 120400,
    magicBytesHex: '89504e470d0a1a0a',
  });
  assert.equal(validPng.valid, true);

  const missingMagic = validateFileUpload({
    filename: 'report-2026.png',
    mimeType: 'image/png',
    sizeBytes: 120400,
  });
  assert.equal(missingMagic.valid, false);

  const traversalAttempt = validateFileUpload({
    filename: '../../etc/passwd.png',
    mimeType: 'image/png',
    sizeBytes: 1024,
    magicBytesHex: '89504e470d0a1a0a',
  });
  assert.equal(traversalAttempt.valid, false);

  const spoofedMagic = validateFileUpload({
    filename: 'exploit.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
    magicBytesHex: '4d5a9000', // EXE MZ header
  });
  assert.equal(spoofedMagic.valid, false);
});

test('Sliding window rate limiter enforces quota, bounds key space, and resets cleanly', () => {
  const limiter = new RateLimiter(60000, 3, 5);
  const t0 = 1000000;

  assert.equal(limiter.consume('ip_1', t0).allowed, true);
  assert.equal(limiter.consume('ip_1', t0 + 100).allowed, true);
  assert.equal(limiter.consume('ip_1', t0 + 200).allowed, true);

  const blocked = limiter.consume('ip_1', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // After window expires, requests are allowed again
  assert.equal(limiter.consume('ip_1', t0 + 60500).allowed, true);

  // Memory cap evicts oldest keys when flooded
  for (let i = 0; i < 20; i++) {
    limiter.consume(`flood_${i}`, t0 + 61000);
  }
  assert.equal(limiter.size <= 5, true);

  limiter.reset('flood_19');
  assert.equal(limiter.size <= 4, true);
});

test('Input sanitization and recovery token hashing', () => {
  const dirty = '<script>alert(1)</script>Hello <b>World</b>';
  assert.equal(sanitizeInput(dirty), 'Hello bWorld/b');

  const { rawToken, tokenHash } = generateRecoveryToken();
  assert.equal(rawToken.startsWith('kr_'), true);
  assert.equal(rawToken.length, 51);
  assert.equal(hashToken(rawToken), tokenHash);

  const magic = generatePrefixedToken('ml');
  assert.equal(magic.rawToken.startsWith('ml_'), true);
});

test('AES-256-GCM at-rest encryption, RFC 6238 TOTP + anti-replay, backup codes & PKCE', () => {
  const master = 'unit-test-master-secret-for-at-rest-gcm-encryption-2026';
  const totpSecret = generateTotpSecret();
  const encrypted = encryptSecretAtRest(totpSecret, master);
  assert.equal(encrypted.startsWith('gcm$'), true);
  assert.equal(decryptSecretAtRest(encrypted, master), totpSecret);
  assert.equal(decryptSecretAtRest(encrypted, 'wrong-master'), null);

  const uri = buildOtpAuthUri({
    issuer: 'Kore Base',
    accountEmail: 'admin@kore.dev',
    secretBase32: totpSecret,
  });
  assert.equal(uri.startsWith('otpauth://totp/'), true);

  const fixedNow = 1_765_000_000_000;
  const step = Math.floor(fixedNow / 1000 / 30);
  const code = computeTotpCode(totpSecret, step);
  assert.equal(code.length, 6);

  const firstVerify = verifyTotpCode(totpSecret, code, fixedNow, null);
  assert.equal(firstVerify.valid, true);
  assert.equal(firstVerify.matchedStep, step);

  // Replaying the exact same step must be blocked
  const replayVerify = verifyTotpCode(totpSecret, code, fixedNow, firstVerify.matchedStep);
  assert.equal(replayVerify.valid, false);

  // Backup codes
  const { rawCodes, codeHashes } = generateBackupCodes(8);
  assert.equal(rawCodes.length, 8);
  assert.equal(codeHashes.includes(hashBackupCode(rawCodes[0])), true);
  assert.equal(codeHashes.includes(hashBackupCode(rawCodes[0].toLowerCase())), true);

  // Purpose-scoped token isolation (cannot confuse mfa_challenge with oauth_state)
  const challenge = signPurposeToken('mfa_challenge', { sub: 'usr_1' }, master, 300);
  assert.equal(verifyPurposeToken<{ sub: string }>(challenge, 'mfa_challenge', master)?.sub, 'usr_1');
  assert.equal(verifyPurposeToken(challenge, 'oauth_state', master), null);

  // PKCE S256
  const pkce = generatePkcePair();
  assert.equal(pkce.codeVerifier.length >= 43, true);
  assert.equal(pkce.codeChallenge.length >= 43, true);
  assert.notEqual(pkce.codeVerifier, pkce.codeChallenge);

  // Scoped API key & device label + sid JWT claim
  const apiKey = generateScopedApiKey();
  assert.equal(apiKey.rawKey.startsWith('kb_live_'), true);
  assert.equal(apiKey.keyPrefix.startsWith('kb_live_'), true);
  assert.equal(hashToken(apiKey.rawKey), apiKey.keyHash);

  assert.equal(
    parseDeviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0'),
    'Chrome · Windows'
  );

  const sessionJwt = signJwt(
    { sub: 'usr_1', email: 'admin@kore.dev', role: UserRole.ADMIN, tv: 1, sid: 'ses_abc123' },
    master,
    3600
  );
  assert.equal(verifyJwt(sessionJwt, master)?.sid, 'ses_abc123');
});
