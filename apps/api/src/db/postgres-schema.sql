-- ============================================================================
-- KORE BASE PLATFORM — CANONICAL POSTGRESQL SCHEMA (v2.1 Wave 1)
-- Default Relational Database Engine: PostgreSQL 16+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 0. AUTOMATIC SQL MIGRATION REGISTRY & STATE SNAPSHOT
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  checksum VARCHAR(64) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kore_state_snapshots (
  id VARCHAR(32) PRIMARY KEY DEFAULT 'primary',
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. USERS TABLE (RBAC, TOTP 2FA, OAuth PKCE Account Linking, Email Verification, Avatar)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'client' CHECK (role IN ('admin', 'client')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  locale VARCHAR(10) NOT NULL DEFAULT 'pt-BR' CHECK (locale IN ('pt-BR', 'es', 'en')),
  department VARCHAR(120) NOT NULL DEFAULT 'General',
  token_version INTEGER NOT NULL DEFAULT 0,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_secret_enc TEXT,
  two_factor_backup_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  two_factor_last_step BIGINT,
  oauth_providers JSONB NOT NULL DEFAULT '[]'::jsonb,
  avatar_url TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- 2. PASSWORD RESETS & ONE-TIME AUTH TOKENS (Password Reset, Email Verification, Magic Link)
CREATE TABLE IF NOT EXISTS password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  purpose VARCHAR(32) NOT NULL DEFAULT 'password_reset'
    CHECK (purpose IN ('password_reset', 'email_verification', 'magic_link')),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_resets_token_hash ON password_resets (token_hash);

-- 3. OBJECT STORAGE METADATA (S3 / Cloudflare R2 / Local Fallback)
CREATE TABLE IF NOT EXISTS storage_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_email VARCHAR(255) NOT NULL,
  scope VARCHAR(24) NOT NULL DEFAULT 'attachment' CHECK (scope IN ('avatar', 'attachment')),
  original_name VARCHAR(255) NOT NULL,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INTEGER NOT NULL,
  driver VARCHAR(16) NOT NULL CHECK (driver IN ('local', 's3')),
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_storage_objects_owner ON storage_objects (owner_id);

-- 4. DYNAMIC SITE SETTINGS & FEATURE FLAGS (Singleton Row id = 'global')
CREATE TABLE IF NOT EXISTS site_settings (
  id VARCHAR(32) PRIMARY KEY DEFAULT 'global',
  flags JSONB NOT NULL DEFAULT '{"registrationEnabled":true,"socialLoginEnabled":true,"magicLinkEnabled":true,"requireAdminMfa":false,"maintenanceMode":false}'::jsonb,
  announcement_banner VARCHAR(280) NOT NULL DEFAULT '',
  public_headline_pt VARCHAR(200) NOT NULL DEFAULT '',
  public_headline_es VARCHAR(200) NOT NULL DEFAULT '',
  public_headline_en VARCHAR(200) NOT NULL DEFAULT '',
  support_email VARCHAR(160) NOT NULL DEFAULT 'support@kore.dev',
  updated_by VARCHAR(255) NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. AUDIT LOGS TABLE (Immutable System Trail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email VARCHAR(255) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(120) NOT NULL,
  category VARCHAR(32) NOT NULL,
  resource VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('success', 'warning', 'error')),
  ip_address VARCHAR(64) NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON audit_logs (category);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_email ON audit_logs (actor_email);

-- 6. DAILY TELEMETRY METRICS TABLE (Dashboard Time-Series)
CREATE TABLE IF NOT EXISTS metrics_daily (
  metric_date DATE PRIMARY KEY,
  users_count INTEGER NOT NULL DEFAULT 0,
  logins_count INTEGER NOT NULL DEFAULT 0,
  actions_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. DEVICE SESSIONS & ROTATING REFRESH TOKENS
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(48) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash VARCHAR(64) NOT NULL UNIQUE,
  previous_refresh_hash VARCHAR(64),
  device_label VARCHAR(120) NOT NULL,
  user_agent VARCHAR(280) NOT NULL,
  ip_address VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id);

-- 8. MULTI-TENANT ORGANIZATIONS, MEMBERS & INVITATIONS
CREATE TABLE IF NOT EXISTS organizations (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  plan VARCHAR(24) NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_members (
  organization_id VARCHAR(48) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(24) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'seller')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS organization_invites (
  id VARCHAR(48) PRIMARY KEY,
  organization_id VARCHAR(48) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(24) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'seller')),
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  invited_by_email VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. SCOPED MACHINE / INTEGRATION API KEYS (kb_live_...)
CREATE TABLE IF NOT EXISTS api_keys (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  key_prefix VARCHAR(28) NOT NULL,
  key_hash VARCHAR(64) NOT NULL UNIQUE,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_email VARCHAR(255) NOT NULL,
  organization_id VARCHAR(48) REFERENCES organizations(id) ON DELETE CASCADE,
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_owner ON api_keys (owner_id);
