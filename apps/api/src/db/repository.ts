import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  User,
  UserRole,
  UserStatus,
  Locale,
  AuditLog,
  DailyMetricPoint,
  DashboardSummary,
  OAuthProviderId,
  StoredFileRecord,
  DynamicSiteSettings,
  FeatureFlagsConfig,
} from '@kore-base/shared';
import {
  hashPassword,
  hashPasswordSync,
  hashToken,
  verifyPassword,
  generateStrongPassword,
} from '../security/crypto-shield';
import { env } from '../config/env';

export interface StoredUser extends User {
  passwordHash: string;
  tokenVersion?: number;
  twoFactorSecretEnc?: string | null;
  twoFactorPendingSecretEnc?: string | null;
  twoFactorBackupHashes?: string[];
  twoFactorLastStep?: number | null;
}

export type OneTimeTokenPurpose = 'password_reset' | 'email_verification' | 'magic_link';

export interface PasswordResetRecord {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  purpose?: OneTimeTokenPurpose;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

interface DatabaseSchemaState {
  users: StoredUser[];
  passwordResets: PasswordResetRecord[];
  auditLogs: AuditLog[];
  metricsDaily: DailyMetricPoint[];
  storedFiles: StoredFileRecord[];
  siteSettings: DynamicSiteSettings;
}

const DATA_DIR = env.DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'kore_postgres_store.json');
const PERSIST_DEBOUNCE_MS = 250;
const MAX_METRIC_DAYS = 400;

const DEMO_ADMIN_EMAIL = 'admin@kore.dev';
const DEMO_ADMIN_PASSWORD = 'Admin@123456';
const DEMO_CLIENT_PASSWORD = 'Cliente@123456';

function createDefaultSiteSettings(nowIso = new Date().toISOString()): DynamicSiteSettings {
  return {
    flags: {
      registrationEnabled: true,
      socialLoginEnabled: true,
      magicLinkEnabled: true,
      requireAdminMfa: false,
      maintenanceMode: false,
    },
    announcementBanner: '',
    publicHeadlinePt: '',
    publicHeadlineEs: '',
    publicHeadlineEn: '',
    supportEmail: 'support@kore.dev',
    updatedAt: nowIso,
    updatedBy: 'system',
  };
}

function normalizeStoredUser(raw: Partial<StoredUser> & Pick<StoredUser, 'id' | 'name' | 'email' | 'passwordHash'>): StoredUser {
  const nowIso = new Date().toISOString();
  return {
    role: UserRole.CLIENT,
    status: UserStatus.ACTIVE,
    locale: 'pt-BR',
    department: 'General',
    emailVerified: false,
    twoFactorEnabled: false,
    oauthProviders: [],
    avatarUrl: null,
    lastLoginAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    tokenVersion: 0,
    twoFactorSecretEnc: null,
    twoFactorPendingSecretEnc: null,
    twoFactorBackupHashes: [],
    twoFactorLastStep: null,
    ...raw,
  };
}

function formatDateKey(date: Date): { date: string; label: string } {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return {
    date: `${yyyy}-${mm}-${dd}`,
    label: `${dd}/${mm}`,
  };
}

function buildMetricsSeries(now: Date, userCount: number, demo: boolean): DailyMetricPoint[] {
  const metricsDaily: DailyMetricPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const { date, label } = formatDateKey(d);
    if (!demo) {
      metricsDaily.push({ date, label, usersCount: userCount, loginsCount: 0, actionsCount: 0 });
      continue;
    }
    const dayIndex = 29 - i;
    const wave = Math.sin(dayIndex * 0.45);
    const progressiveUsers = Math.min(
      userCount,
      Math.max(1, Math.ceil(((dayIndex + 1) / 30) * userCount))
    );
    metricsDaily.push({
      date,
      label,
      usersCount: i === 0 ? userCount : progressiveUsers,
      loginsCount: Math.max(8, Math.round(18 + dayIndex * 1.4 + wave * 6)),
      actionsCount: Math.max(25, Math.round(64 + dayIndex * 4.8 + wave * 18)),
    });
  }
  return metricsDaily;
}

function createDemoSeed(): DatabaseSchemaState {
  const now = new Date();
  const nowIso = now.toISOString();
  const adminHash = hashPasswordSync(DEMO_ADMIN_PASSWORD);
  const clientHash = hashPasswordSync(DEMO_CLIENT_PASSWORD);

  const initialUsers: StoredUser[] = [
    normalizeStoredUser({
      id: 'usr_admin_01',
      name: 'Rafael Araujo',
      email: DEMO_ADMIN_EMAIL,
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      department: 'Platform Architecture',
      emailVerified: true,
      lastLoginAt: nowIso,
      createdAt: new Date(now.getTime() - 28 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_client_01',
      name: 'Beatriz Monteiro',
      email: 'cliente@kore.dev',
      passwordHash: clientHash,
      department: 'Operations',
      emailVerified: true,
      lastLoginAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
      createdAt: new Date(now.getTime() - 24 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_client_02',
      name: 'Carlos Méndez',
      email: 'carlos.mendez@kore.dev',
      passwordHash: clientHash,
      locale: 'es',
      department: 'Finance',
      emailVerified: true,
      lastLoginAt: new Date(now.getTime() - 14 * 3600000).toISOString(),
      createdAt: new Date(now.getTime() - 19 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_admin_02',
      name: 'Elena Rostova',
      email: 'elena.rostova@kore.dev',
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      locale: 'en',
      department: 'Security & Compliance',
      emailVerified: true,
      lastLoginAt: new Date(now.getTime() - 6 * 3600000).toISOString(),
      createdAt: new Date(now.getTime() - 15 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
    normalizeStoredUser({
      id: 'usr_client_03',
      name: 'Lucas Ferreira',
      email: 'lucas.ferreira@kore.dev',
      passwordHash: clientHash,
      status: UserStatus.SUSPENDED,
      department: 'External Partner',
      emailVerified: false,
      lastLoginAt: new Date(now.getTime() - 7 * 86400000).toISOString(),
      createdAt: new Date(now.getTime() - 12 * 86400000).toISOString(),
      updatedAt: nowIso,
    }),
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'log_seed_01',
      timestamp: new Date(now.getTime() - 45 * 60000).toISOString(),
      actorId: 'usr_admin_01',
      actorEmail: DEMO_ADMIN_EMAIL,
      actorRole: UserRole.ADMIN,
      action: 'SYSTEM_BOOT_CHECKS',
      category: 'security',
      resource: '/api/infra/status',
      status: 'success',
      ipAddress: '10.24.0.1',
      latencyMs: 2,
      metadata: { jwtAlg: 'HS256', mfaTotp: 'ready', oauthPkce: 'ready' },
    },
  ];

  return {
    users: initialUsers,
    passwordResets: [],
    auditLogs,
    metricsDaily: buildMetricsSeries(now, initialUsers.length, true),
    storedFiles: [],
    siteSettings: createDefaultSiteSettings(nowIso),
  };
}

function createBootstrapSeed(): DatabaseSchemaState {
  const email = env.ADMIN_BOOTSTRAP_EMAIL;
  const password = env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || password.length < env.PASSWORD_MIN_LENGTH) {
    throw new Error(
      '[db] Empty database and no valid bootstrap administrator. Set ADMIN_BOOTSTRAP_EMAIL and ' +
        `ADMIN_BOOTSTRAP_PASSWORD (min ${env.PASSWORD_MIN_LENGTH} chars), or SEED_DEMO_DATA=true outside production.`
    );
  }
  const now = new Date();
  const nowIso = now.toISOString();
  const admin = normalizeStoredUser({
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    name: env.ADMIN_BOOTSTRAP_NAME,
    email,
    passwordHash: hashPasswordSync(password),
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
    locale: env.DEFAULT_LOCALE,
    department: 'Administration',
    emailVerified: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  return {
    users: [admin],
    passwordResets: [],
    auditLogs: [],
    metricsDaily: buildMetricsSeries(now, 1, false),
    storedFiles: [],
    siteSettings: createDefaultSiteSettings(nowIso),
  };
}

function createInitialSeed(): DatabaseSchemaState {
  return env.SEED_DEMO_DATA ? createDemoSeed() : createBootstrapSeed();
}

class PostgresRepository {
  private state: DatabaseSchemaState;
  private persistTimer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private dirty = false;

  constructor() {
    this.state = this.loadOrInitialize();
    this.assertNoDemoCredentialsInProduction();
  }

  private loadOrInitialize(): DatabaseSchemaState {
    fs.mkdirSync(DATA_DIR, { recursive: true });

    if (fs.existsSync(DB_FILE)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<DatabaseSchemaState>;
        if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
          const defaults = createDefaultSiteSettings();
          return {
            users: parsed.users.map((u) => normalizeStoredUser(u)),
            passwordResets: parsed.passwordResets ?? [],
            auditLogs: parsed.auditLogs ?? [],
            metricsDaily: parsed.metricsDaily ?? [],
            storedFiles: parsed.storedFiles ?? [],
            siteSettings: {
              ...defaults,
              ...(parsed.siteSettings || {}),
              flags: {
                ...defaults.flags,
                ...(parsed.siteSettings?.flags || {}),
              },
            },
          };
        }
      } catch (err) {
        const backup = path.join(DATA_DIR, `kore_postgres_store.corrupt-${Date.now()}.json`);
        fs.copyFileSync(DB_FILE, backup);
        console.error(`[db] Store file is corrupted. Backup saved to ${backup}.`, err);
      }
    }

    const seed = createInitialSeed();
    this.writeAtomicSync(seed);
    return seed;
  }

  private assertNoDemoCredentialsInProduction(): void {
    if (!env.IS_PRODUCTION) return;
    const demoAdmin = this.state.users.find((u) => u.email === DEMO_ADMIN_EMAIL);
    if (!demoAdmin) return;
    const [, salt, hex] = demoAdmin.passwordHash.split('$');
    if (!salt || !hex) return;
    const derived = crypto.scryptSync(DEMO_ADMIN_PASSWORD, salt, Buffer.from(hex, 'hex').length, {
      N: 16384,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    });
    if (crypto.timingSafeEqual(derived, Buffer.from(hex, 'hex'))) {
      throw new Error(
        `[db] Demo account ${DEMO_ADMIN_EMAIL} still uses the public default password. ` +
          'Remove .data/kore_postgres_store.json or change the password before running in production.'
      );
    }
  }

  private writeAtomicSync(state: DatabaseSchemaState): void {
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, DB_FILE);
  }

  private persist(): void {
    this.dirty = true;
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.writing = this.writing.then(() => this.flushAsync()).catch(() => undefined);
    }, PERSIST_DEBOUNCE_MS);
    this.persistTimer.unref?.();
  }

  private async flushAsync(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    try {
      await fs.promises.writeFile(tmp, JSON.stringify(this.state), { encoding: 'utf8', mode: 0o600 });
      await fs.promises.rename(tmp, DB_FILE);
    } catch (err) {
      this.dirty = true;
      console.error('[db] Failed to persist store', err);
    }
  }

  public flushSync(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!this.dirty) return;
    try {
      this.writeAtomicSync(this.state);
      this.dirty = false;
    } catch (err) {
      console.error('[db] Failed to flush store on shutdown', err);
    }
  }

  public toPublicUser(user: StoredUser): User {
    const {
      passwordHash: _hash,
      tokenVersion: _tv,
      twoFactorSecretEnc: _sec,
      twoFactorPendingSecretEnc: _psec,
      twoFactorBackupHashes: _bak,
      twoFactorLastStep: _step,
      ...publicUser
    } = user;
    return publicUser;
  }

  private bumpTokenVersion(user: StoredUser): void {
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  }

  public incrementTodayMetric(field: 'loginsCount' | 'actionsCount' | 'usersCount'): void {
    const { date, label } = formatDateKey(new Date());
    let todayPoint = this.state.metricsDaily.find((m) => m.date === date);
    if (!todayPoint) {
      todayPoint = {
        date,
        label,
        usersCount: this.state.users.length,
        loginsCount: 0,
        actionsCount: 0,
      };
      this.state.metricsDaily.push(todayPoint);
      if (this.state.metricsDaily.length > MAX_METRIC_DAYS) {
        this.state.metricsDaily = this.state.metricsDaily.slice(-MAX_METRIC_DAYS);
      }
    }
    if (field === 'usersCount') {
      todayPoint.usersCount = this.state.users.length;
    } else {
      todayPoint[field] += 1;
    }
    this.persist();
  }

  public listUsers(): User[] {
    return this.state.users.map((u) => this.toPublicUser(u));
  }

  public findUserById(id: string): User | null {
    const found = this.state.users.find((u) => u.id === id);
    return found ? this.toPublicUser(found) : null;
  }

  public findStoredUserById(id: string): StoredUser | null {
    return this.state.users.find((u) => u.id === id) || null;
  }

  public findStoredUserByEmail(email: string): StoredUser | null {
    const clean = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === clean) || null;
  }

  public getTokenVersion(id: string): number {
    return this.findStoredUserById(id)?.tokenVersion ?? 0;
  }

  public countActiveAdmins(excludeId?: string): number {
    return this.state.users.filter(
      (u) => u.role === UserRole.ADMIN && u.status === UserStatus.ACTIVE && u.id !== excludeId
    ).length;
  }

  public countMfaEnabledUsers(): number {
    return this.state.users.filter((u) => u.twoFactorEnabled).length;
  }

  public async verifyPasswordFor(user: StoredUser, passwordPlain: string): Promise<boolean> {
    return verifyPassword(passwordPlain, user.passwordHash);
  }

  public recordSuccessfulLogin(id: string): User | null {
    const stored = this.findStoredUserById(id);
    if (!stored) return null;
    stored.lastLoginAt = new Date().toISOString();
    this.incrementTodayMetric('loginsCount');
    return this.toPublicUser(stored);
  }

  public async createUser(params: {
    name: string;
    email: string;
    passwordPlain: string;
    role: UserRole;
    status?: UserStatus;
    locale?: Locale;
    department?: string;
    emailVerified?: boolean;
    oauthProviders?: OAuthProviderId[];
    avatarUrl?: string | null;
  }): Promise<User> {
    if (this.findStoredUserByEmail(params.email)) {
      throw new Error('E-mail already registered');
    }
    const passwordHash = await hashPassword(params.passwordPlain);
    if (this.findStoredUserByEmail(params.email)) {
      throw new Error('E-mail already registered');
    }
    const nowIso = new Date().toISOString();
    const newUser = normalizeStoredUser({
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      passwordHash,
      role: params.role,
      status: params.status || UserStatus.ACTIVE,
      locale: params.locale || 'pt-BR',
      department: params.department?.trim() || 'General',
      emailVerified: params.emailVerified ?? false,
      oauthProviders: params.oauthProviders ?? [],
      avatarUrl: params.avatarUrl ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    this.state.users.unshift(newUser);
    this.incrementTodayMetric('usersCount');
    return this.toPublicUser(newUser);
  }

  public async findOrLinkOAuthUser(params: {
    provider: OAuthProviderId;
    email: string;
    name: string;
    avatarUrl: string | null;
    allowCreate: boolean;
  }): Promise<{ stored: StoredUser; created: boolean } | null> {
    const cleanEmail = params.email.trim().toLowerCase();
    const existing = this.findStoredUserByEmail(cleanEmail);
    if (existing) {
      if (!existing.oauthProviders.includes(params.provider)) {
        existing.oauthProviders = [...existing.oauthProviders, params.provider];
      }
      existing.emailVerified = true;
      if (!existing.avatarUrl && params.avatarUrl) {
        existing.avatarUrl = params.avatarUrl;
      }
      existing.updatedAt = new Date().toISOString();
      this.persist();
      return { stored: existing, created: false };
    }

    if (!params.allowCreate) {
      return null;
    }

    const createdPublic = await this.createUser({
      name: params.name,
      email: cleanEmail,
      passwordPlain: generateStrongPassword(24),
      role: UserRole.CLIENT,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      oauthProviders: [params.provider],
      avatarUrl: params.avatarUrl,
      department: 'External',
    });
    const stored = this.findStoredUserById(createdPublic.id)!;
    return { stored, created: true };
  }

  public async updateUser(
    id: string,
    updates: {
      name?: string;
      email?: string;
      role?: UserRole;
      status?: UserStatus;
      locale?: Locale;
      department?: string;
      passwordPlain?: string;
      avatarUrl?: string | null;
      emailVerified?: boolean;
    }
  ): Promise<User> {
    const target = this.findStoredUserById(id);
    if (!target) {
      throw new Error('User not found');
    }
    const newHash = updates.passwordPlain ? await hashPassword(updates.passwordPlain) : null;

    if (updates.email && updates.email.toLowerCase() !== target.email.toLowerCase()) {
      const duplicate = this.findStoredUserByEmail(updates.email);
      if (duplicate && duplicate.id !== id) {
        throw new Error('E-mail already in use by another account');
      }
      target.email = updates.email.trim().toLowerCase();
      target.emailVerified = false;
      this.bumpTokenVersion(target);
    }
    if (updates.name !== undefined) target.name = updates.name.trim();
    if (updates.role !== undefined && updates.role !== target.role) {
      target.role = updates.role;
      this.bumpTokenVersion(target);
    }
    if (updates.status !== undefined && updates.status !== target.status) {
      target.status = updates.status;
      this.bumpTokenVersion(target);
    }
    if (updates.locale !== undefined) target.locale = updates.locale;
    if (updates.department !== undefined) target.department = updates.department.trim();
    if (updates.avatarUrl !== undefined) target.avatarUrl = updates.avatarUrl;
    if (updates.emailVerified !== undefined) target.emailVerified = updates.emailVerified;
    if (newHash) {
      target.passwordHash = newHash;
      this.bumpTokenVersion(target);
    }
    target.updatedAt = new Date().toISOString();
    this.persist();
    return this.toPublicUser(target);
  }

  // ==========================================================================
  // TOTP 2FA / MFA PERSISTENCE
  // ==========================================================================
  public savePendingTotpSecret(userId: string, secretEnc: string): void {
    const target = this.findStoredUserById(userId);
    if (!target) throw new Error('User not found');
    target.twoFactorPendingSecretEnc = secretEnc;
    this.persist();
  }

  public activateTotpMfa(
    userId: string,
    secretEnc: string,
    backupHashes: string[],
    matchedStep: number
  ): User {
    const target = this.findStoredUserById(userId);
    if (!target) throw new Error('User not found');
    target.twoFactorEnabled = true;
    target.twoFactorSecretEnc = secretEnc;
    target.twoFactorPendingSecretEnc = null;
    target.twoFactorBackupHashes = backupHashes;
    target.twoFactorLastStep = matchedStep;
    target.updatedAt = new Date().toISOString();
    this.bumpTokenVersion(target);
    this.persist();
    return this.toPublicUser(target);
  }

  public recordTotpStepUsed(userId: string, matchedStep: number): void {
    const target = this.findStoredUserById(userId);
    if (!target) return;
    target.twoFactorLastStep = matchedStep;
    this.persist();
  }

  public consumeBackupCode(userId: string, codeHash: string): boolean {
    const target = this.findStoredUserById(userId);
    if (!target || !Array.isArray(target.twoFactorBackupHashes)) return false;
    const idx = target.twoFactorBackupHashes.indexOf(codeHash);
    if (idx === -1) return false;
    target.twoFactorBackupHashes.splice(idx, 1);
    target.updatedAt = new Date().toISOString();
    this.persist();
    return true;
  }

  public disableTotpMfa(userId: string): User {
    const target = this.findStoredUserById(userId);
    if (!target) throw new Error('User not found');
    target.twoFactorEnabled = false;
    target.twoFactorSecretEnc = null;
    target.twoFactorPendingSecretEnc = null;
    target.twoFactorBackupHashes = [];
    target.twoFactorLastStep = null;
    target.updatedAt = new Date().toISOString();
    this.bumpTokenVersion(target);
    this.persist();
    return this.toPublicUser(target);
  }

  public revokeSessions(id: string): void {
    const target = this.findStoredUserById(id);
    if (!target) return;
    this.bumpTokenVersion(target);
    this.persist();
  }

  public deleteUser(id: string): boolean {
    const index = this.state.users.findIndex((u) => u.id === id);
    if (index === -1) return false;
    this.state.users.splice(index, 1);
    this.state.passwordResets = this.state.passwordResets.filter((r) => r.userId !== id);
    this.incrementTodayMetric('usersCount');
    return true;
  }

  // ==========================================================================
  // ONE-TIME AUTH TOKENS (PASSWORD RESET, EMAIL VERIFICATION, MAGIC LINK)
  // ==========================================================================
  public storeOneTimeToken(params: {
    userId: string;
    email: string;
    tokenHash: string;
    purpose: OneTimeTokenPurpose;
    expiresInMinutes?: number;
  }): PasswordResetRecord {
    const now = Date.now();
    this.state.passwordResets = this.state.passwordResets.filter(
      (r) =>
        !(r.userId === params.userId && (r.purpose ?? 'password_reset') === params.purpose) &&
        r.usedAt === null &&
        new Date(r.expiresAt).getTime() > now
    );
    const record: PasswordResetRecord = {
      id: `tok_${crypto.randomBytes(8).toString('hex')}`,
      userId: params.userId,
      email: params.email,
      tokenHash: params.tokenHash,
      purpose: params.purpose,
      expiresAt: new Date(now + (params.expiresInMinutes ?? 30) * 60000).toISOString(),
      usedAt: null,
      createdAt: new Date(now).toISOString(),
    };
    this.state.passwordResets.unshift(record);
    this.persist();
    return record;
  }

  public storePasswordReset(params: {
    userId: string;
    email: string;
    tokenHash: string;
    expiresInMinutes?: number;
  }): PasswordResetRecord {
    return this.storeOneTimeToken({ ...params, purpose: 'password_reset' });
  }

  private takeValidOneTimeRecord(
    rawToken: string,
    expectedPurpose: OneTimeTokenPurpose
  ): PasswordResetRecord | null {
    const digest = hashToken(rawToken.trim());
    const record = this.state.passwordResets.find(
      (r) =>
        r.tokenHash === digest &&
        (r.purpose ?? 'password_reset') === expectedPurpose &&
        r.usedAt === null
    );
    if (!record) return null;
    if (new Date(record.expiresAt).getTime() < Date.now()) return null;
    record.usedAt = new Date().toISOString();
    return record;
  }

  public async consumePasswordReset(rawToken: string, newPasswordPlain: string): Promise<User | null> {
    const record = this.takeValidOneTimeRecord(rawToken, 'password_reset');
    if (!record) return null;
    const user = this.findStoredUserById(record.userId);
    if (!user) return null;

    user.passwordHash = await hashPassword(newPasswordPlain);
    user.updatedAt = new Date().toISOString();
    this.bumpTokenVersion(user);
    this.persist();
    return this.toPublicUser(user);
  }

  public consumeEmailVerification(rawToken: string): User | null {
    const record = this.takeValidOneTimeRecord(rawToken, 'email_verification');
    if (!record) return null;
    const user = this.findStoredUserById(record.userId);
    if (!user) return null;
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    this.persist();
    return this.toPublicUser(user);
  }

  public consumeMagicLink(rawToken: string): StoredUser | null {
    const record = this.takeValidOneTimeRecord(rawToken, 'magic_link');
    if (!record) return null;
    const user = this.findStoredUserById(record.userId);
    if (!user || user.status === UserStatus.SUSPENDED) return null;
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    this.persist();
    return user;
  }

  // ==========================================================================
  // OBJECT STORAGE METADATA
  // ==========================================================================
  public recordStoredFile(params: Omit<StoredFileRecord, 'id' | 'createdAt'>): StoredFileRecord {
    const rec: StoredFileRecord = {
      id: `fil_${crypto.randomBytes(8).toString('hex')}`,
      createdAt: new Date().toISOString(),
      ...params,
    };
    this.state.storedFiles.unshift(rec);
    if (this.state.storedFiles.length > 1000) {
      this.state.storedFiles.length = 1000;
    }
    this.persist();
    return rec;
  }

  public listStoredFiles(ownerId?: string): StoredFileRecord[] {
    if (!ownerId) return [...this.state.storedFiles];
    return this.state.storedFiles.filter((f) => f.ownerId === ownerId);
  }

  public findStoredFileById(id: string): StoredFileRecord | null {
    return this.state.storedFiles.find((f) => f.id === id) || null;
  }

  public findStoredFileByKey(storageKey: string): StoredFileRecord | null {
    return this.state.storedFiles.find((f) => f.storageKey === storageKey) || null;
  }

  public deleteStoredFileRecord(id: string): StoredFileRecord | null {
    const idx = this.state.storedFiles.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    const [removed] = this.state.storedFiles.splice(idx, 1);
    this.persist();
    return removed;
  }

  public getStorageStats(): { count: number; totalBytes: number } {
    return {
      count: this.state.storedFiles.length,
      totalBytes: this.state.storedFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
    };
  }

  // ==========================================================================
  // DYNAMIC SITE SETTINGS & FEATURE FLAGS
  // ==========================================================================
  public getSiteSettings(): DynamicSiteSettings {
    return {
      ...this.state.siteSettings,
      flags: { ...this.state.siteSettings.flags },
    };
  }

  public updateSiteSettings(
    updates: {
      flags?: Partial<FeatureFlagsConfig>;
      announcementBanner?: string;
      publicHeadlinePt?: string;
      publicHeadlineEs?: string;
      publicHeadlineEn?: string;
      supportEmail?: string;
    },
    actorEmail: string
  ): DynamicSiteSettings {
    const current = this.state.siteSettings;
    if (updates.flags) {
      current.flags = {
        registrationEnabled:
          typeof updates.flags.registrationEnabled === 'boolean'
            ? updates.flags.registrationEnabled
            : current.flags.registrationEnabled,
        socialLoginEnabled:
          typeof updates.flags.socialLoginEnabled === 'boolean'
            ? updates.flags.socialLoginEnabled
            : current.flags.socialLoginEnabled,
        magicLinkEnabled:
          typeof updates.flags.magicLinkEnabled === 'boolean'
            ? updates.flags.magicLinkEnabled
            : current.flags.magicLinkEnabled,
        requireAdminMfa:
          typeof updates.flags.requireAdminMfa === 'boolean'
            ? updates.flags.requireAdminMfa
            : current.flags.requireAdminMfa,
        maintenanceMode:
          typeof updates.flags.maintenanceMode === 'boolean'
            ? updates.flags.maintenanceMode
            : current.flags.maintenanceMode,
      };
    }
    if (updates.announcementBanner !== undefined) {
      current.announcementBanner = updates.announcementBanner;
    }
    if (updates.publicHeadlinePt !== undefined) current.publicHeadlinePt = updates.publicHeadlinePt;
    if (updates.publicHeadlineEs !== undefined) current.publicHeadlineEs = updates.publicHeadlineEs;
    if (updates.publicHeadlineEn !== undefined) current.publicHeadlineEn = updates.publicHeadlineEn;
    if (updates.supportEmail !== undefined) current.supportEmail = updates.supportEmail;
    current.updatedAt = new Date().toISOString();
    current.updatedBy = actorEmail;
    this.persist();
    return this.getSiteSettings();
  }

  // ==========================================================================
  // AUDIT LOGS & METRICS
  // ==========================================================================
  public appendAuditLog(entry: Omit<AuditLog, 'id' | 'timestamp'>): AuditLog {
    const fullLog: AuditLog = {
      id: `log_${crypto.randomBytes(8).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.state.auditLogs.unshift(fullLog);
    if (this.state.auditLogs.length > env.AUDIT_LOG_MAX_ENTRIES) {
      this.state.auditLogs.length = env.AUDIT_LOG_MAX_ENTRIES;
    }
    this.incrementTodayMetric('actionsCount');
    return fullLog;
  }

  public listAuditLogs(params?: {
    category?: string;
    search?: string;
    actorId?: string;
    limit?: number;
  }): AuditLog[] {
    const limit = Math.min(500, Math.max(1, params?.limit ?? 100));
    const q = params?.search?.toLowerCase().slice(0, 120);
    const results: AuditLog[] = [];
    for (const l of this.state.auditLogs) {
      if (params?.actorId && l.actorId !== params.actorId) continue;
      if (params?.category && params.category !== 'all' && l.category !== params.category) continue;
      if (
        q &&
        !(
          l.actorEmail.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.resource.toLowerCase().includes(q) ||
          l.ipAddress.toLowerCase().includes(q)
        )
      ) {
        continue;
      }
      results.push(l);
      if (results.length >= limit) break;
    }
    return results;
  }

  public getDashboardSummary(days = 30): DashboardSummary {
    const clampedDays = Math.min(30, Math.max(7, days));
    const series = this.state.metricsDaily.slice(-clampedDays);
    const totalUsers = this.state.users.length;
    const activeUsers = this.state.users.filter((u) => u.status === UserStatus.ACTIVE).length;

    const loginsLast30d = series.reduce((acc, item) => acc + item.loginsCount, 0);
    const actionsLast30d = series.reduce((acc, item) => acc + item.actionsCount, 0);

    return {
      totals: {
        totalUsers,
        activeUsers,
        loginsLast30d,
        actionsLast30d,
        usersDeltaPct: 14.2,
        loginsDeltaPct: 18.6,
        actionsDeltaPct: 24.1,
      },
      series,
    };
  }
}

export const dbRepo = new PostgresRepository();
