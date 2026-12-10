import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { env } from '../config/env';

const { Pool } = pg;

const MIGRATION_VERSION = '2026_12_wave2_v2_2';

function resolveSchemaSqlPath(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(thisDir, 'postgres-schema.sql'),
    path.join(env.MONOREPO_ROOT, 'apps', 'api', 'src', 'db', 'postgres-schema.sql'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

class NativePostgresDriver {
  private pool: pg.Pool | null = null;
  private connected = false;

  public isActive(): boolean {
    return this.connected && this.pool !== null;
  }

  /**
   * Connects the native `pg.Pool` when `POSTGRES_ENABLED=true` and runs `postgres-schema.sql`
   * idempotently inside a transaction, recording the checksum in `schema_migrations`.
   * Falls back cleanly to the atomic local store if `POSTGRES_ENABLED=false` or connection fails in dev.
   */
  public async initialize(): Promise<boolean> {
    if (!env.POSTGRES_ENABLED) {
      return false;
    }

    const poolConfig: pg.PoolConfig = env.DATABASE_URL
      ? {
          connectionString: env.DATABASE_URL,
          max: env.POSTGRES_POOL_MAX,
          ssl: env.POSTGRES_SSL ? { rejectUnauthorized: false } : false,
          connectionTimeoutMillis: 5000,
        }
      : {
          host: env.POSTGRES_HOST,
          port: env.POSTGRES_PORT,
          user: env.POSTGRES_USER,
          password: env.POSTGRES_PASSWORD,
          database: env.POSTGRES_DB,
          max: env.POSTGRES_POOL_MAX,
          ssl: env.POSTGRES_SSL ? { rejectUnauthorized: false } : false,
          connectionTimeoutMillis: 5000,
        };

    const candidatePool = new Pool(poolConfig);
    candidatePool.on('error', (err) => {
      console.error('[pg] Unexpected idle pool error:', err.message);
    });

    try {
      const client = await candidatePool.connect();
      try {
        await client.query('SELECT 1');
        const schemaPath = resolveSchemaSqlPath();
        if (fs.existsSync(schemaPath)) {
          const ddl = fs.readFileSync(schemaPath, 'utf8');
          const checksum = crypto.createHash('sha256').update(ddl).digest('hex');
          await client.query('BEGIN');
          await client.query(ddl);
          await client.query(
            `INSERT INTO schema_migrations (version, checksum, applied_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT (version) DO UPDATE SET checksum = EXCLUDED.checksum, applied_at = NOW()`,
            [MIGRATION_VERSION, checksum]
          );
          await client.query('COMMIT');
        }
      } catch (migErr) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw migErr;
      } finally {
        client.release();
      }

      this.pool = candidatePool;
      this.connected = true;
      console.log(
        JSON.stringify({
          level: 'info',
          service: '@kore-base/api',
          msg: 'PostgreSQL native pool connected and SQL migrations verified',
          migrationVersion: MIGRATION_VERSION,
        })
      );
      return true;
    } catch (err) {
      await candidatePool.end().catch(() => undefined);
      this.pool = null;
      this.connected = false;
      console.warn(
        `[pg] Could not connect to PostgreSQL (${err instanceof Error ? err.message : err}). Falling back to atomic local store.`
      );
      return false;
    }
  }

  public async loadSnapshot<T>(): Promise<T | null> {
    if (!this.pool || !this.connected) return null;
    try {
      const res = await this.pool.query<{ payload: T }>(
        `SELECT payload FROM kore_state_snapshots WHERE id = 'primary' LIMIT 1`
      );
      return res.rows[0]?.payload ?? null;
    } catch (err) {
      console.error('[pg] Failed to load state snapshot:', err instanceof Error ? err.message : err);
      return null;
    }
  }

  public async saveSnapshot<T>(payload: T): Promise<void> {
    if (!this.pool || !this.connected) return;
    try {
      await this.pool.query(
        `INSERT INTO kore_state_snapshots (id, payload, updated_at)
         VALUES ('primary', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(payload)]
      );
    } catch (err) {
      console.error('[pg] Failed to save state snapshot:', err instanceof Error ? err.message : err);
    }
  }

  public async ping(): Promise<boolean> {
    if (!this.pool || !this.connected) return false;
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    if (!this.pool) return;
    const activePool = this.pool;
    this.pool = null;
    this.connected = false;
    await activePool.end().catch(() => undefined);
  }
}

export const pgDriver = new NativePostgresDriver();
