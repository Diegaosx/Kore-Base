export enum UserRole {
  ADMIN = 'admin',
  CLIENT = 'client',
}

export enum UserStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

export type Locale = 'pt-BR' | 'es' | 'en';

export type OAuthProviderId = 'google' | 'github';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  locale: Locale;
  department: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  oauthProviders: OAuthProviderId[];
  avatarUrl: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  category:
    | 'auth'
    | 'users'
    | 'profile'
    | 'security'
    | 'queue'
    | 'llm'
    | 'mail'
    | 'webhook'
    | 'storage'
    | 'settings'
    | 'organizations'
    | 'apikeys';
  resource: string;
  status: 'success' | 'warning' | 'error';
  ipAddress: string;
  latencyMs: number;
  metadata: Record<string, string | number | boolean | null>;
}

export interface DailyMetricPoint {
  date: string;
  label: string;
  usersCount: number;
  loginsCount: number;
  actionsCount: number;
}

export interface DashboardSummary {
  totals: {
    totalUsers: number;
    activeUsers: number;
    loginsLast30d: number;
    actionsLast30d: number;
    usersDeltaPct: number;
    loginsDeltaPct: number;
    actionsDeltaPct: number;
  };
  series: DailyMetricPoint[];
}

export interface QueueJobRecord {
  id: string;
  queueName: 'email-dispatch' | 'audit-sync' | 'webhook-delivery' | 'llm-processing';
  name: string;
  status: 'waiting' | 'active' | 'completed' | 'failed';
  attempts: number;
  maxAttempts: number;
  payload: Record<string, unknown>;
  result?: string;
  createdAt: string;
  processedAt?: string;
}

export type LLMProviderId = 'gemini' | 'openrouter' | 'llama';

export type StorageDriverId = 'local' | 's3';

export interface StoredFileRecord {
  id: string;
  ownerId: string;
  ownerEmail: string;
  scope: 'avatar' | 'attachment';
  originalName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  driver: StorageDriverId;
  publicUrl: string;
  createdAt: string;
}

export interface FeatureFlagsConfig {
  registrationEnabled: boolean;
  socialLoginEnabled: boolean;
  magicLinkEnabled: boolean;
  requireAdminMfa: boolean;
  maintenanceMode: boolean;
}

export interface DynamicSiteSettings {
  flags: FeatureFlagsConfig;
  announcementBanner: string;
  publicHeadlinePt: string;
  publicHeadlineEs: string;
  publicHeadlineEn: string;
  supportEmail: string;
  updatedAt: string;
  updatedBy: string;
}

export interface PublicAuthConfig {
  flags: FeatureFlagsConfig;
  oauth: {
    google: { configured: boolean; devSandboxAvailable: boolean };
    github: { configured: boolean; devSandboxAvailable: boolean };
  };
}

// ============================================================================
// WAVE 2: DEVICE SESSIONS, MULTI-TENANT ORGANIZATIONS & SCOPED API KEYS
// ============================================================================
export interface DeviceSessionView {
  id: string;
  userId: string;
  deviceLabel: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export type OrganizationRole = 'owner' | 'admin' | 'member' | 'seller';
export type OrganizationPlan = 'free' | 'pro' | 'enterprise';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: OrganizationPlan;
  ownerId: string;
  membersCount: number;
  myRole?: OrganizationRole;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  organizationId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: OrganizationRole;
  joinedAt: string;
}

export interface OrganizationInvite {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: OrganizationRole;
  invitedByEmail: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export type ApiKeyScope =
  | 'metrics:read'
  | 'users:read'
  | 'storage:write'
  | 'llm:execute'
  | 'webhooks:trigger';

export interface ApiKeyView {
  id: string;
  name: string;
  keyPrefix: string;
  ownerId: string;
  ownerEmail: string;
  organizationId: string | null;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface InfrastructureStatus {
  database: {
    engine: 'PostgreSQL';
    mode: 'native-pg-pool' | 'embedded-transactional-store';
    host: string;
    databaseName: string;
    poolMax: number;
    connected: boolean;
  };
  cacheAndQueue: {
    redisEnabled: boolean;
    bullmqEnabled: boolean;
    mode: 'redis-bullmq' | 'in-memory-fallback';
    redisHost: string;
    activeQueues: string[];
    cachedKeysCount: number;
    jobsSummary: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
    };
  };
  storage: {
    driver: StorageDriverId;
    bucket: string;
    endpoint: string;
    storedFilesCount: number;
    totalBytes: number;
  };
  llm: {
    geminiConfigured: boolean;
    geminiModel: string;
    openRouterConfigured: boolean;
    openRouterModel: string;
    llamaConfigured: boolean;
    llamaModel: string;
  };
  mail: {
    provider: 'resend' | 'smtp';
    fromAddress: string;
    resendConfigured: boolean;
    smtpConfigured: boolean;
    smtpHost: string;
    sentCount: number;
  };
  security: {
    jwtAlgorithm: 'HS256';
    jwtExpiresInSeconds: number;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
    authRateLimitMax: number;
    webhookHmacEnabled: boolean;
    maxUploadSizeBytes: number;
    totpMfaEnabledUsers: number;
    oauthGoogleConfigured: boolean;
    oauthGithubConfigured: boolean;
  };
}

/**
 * Safe public snapshot exposed by `GET /api/public/status` for decoupled public frontends (`apps/web`).
 * Never contains secrets, internal hostnames, or user PII.
 */
export interface PublicPlatformStatus {
  name: string;
  version: string;
  status: 'operational' | 'maintenance';
  locales: Locale[];
  capabilities: string[];
  announcementBanner: string;
  headlines: Record<Locale, string>;
  supportEmail: string;
  updatedAt: string;
}
