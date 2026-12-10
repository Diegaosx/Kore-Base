import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import { validateFileUpload } from '../security/crypto-shield';
import { StorageDriverId } from '@kore-base/shared';

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function deriveAwsSigningKey(secretKey: string, dateStamp: string, region: string, service = 's3'): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

function formatAmzDates(date = new Date()): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function encodeS3Key(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export interface UploadedObjectResult {
  storageKey: string;
  driver: StorageDriverId;
  publicUrl: string;
  sizeBytes: number;
  sanitizedFilename: string;
}

class ObjectStorageService {
  public isS3Configured(): boolean {
    return Boolean(
      env.STORAGE_DRIVER === 's3' &&
        env.S3_ENDPOINT &&
        env.S3_BUCKET &&
        env.S3_ACCESS_KEY_ID &&
        env.S3_SECRET_ACCESS_KEY
    );
  }

  public getActiveDriver(): StorageDriverId {
    return this.isS3Configured() ? 's3' : 'local';
  }

  /**
   * Validates binary magic bytes, MIME allowlist, path safety and size, then writes to S3/R2 or local disk.
   */
  public async putValidatedObject(params: {
    filename: string;
    mimeType: string;
    buffer: Buffer;
    scope: 'avatar' | 'attachment';
  }): Promise<UploadedObjectResult> {
    if (!Buffer.isBuffer(params.buffer) || params.buffer.length === 0) {
      throw new Error('Empty file payload');
    }

    const magicBytesHex = params.buffer.subarray(0, 16).toString('hex');
    const check = validateFileUpload(
      {
        filename: params.filename,
        mimeType: params.mimeType,
        sizeBytes: params.buffer.length,
        magicBytesHex,
      },
      env.MAX_UPLOAD_SIZE_BYTES
    );

    if (!check.valid) {
      throw new Error(check.reason || 'File rejected by upload security policy');
    }

    const ext = path.extname(check.sanitizedFilename).toLowerCase();
    const storageKey = `${params.scope}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;

    if (this.isS3Configured()) {
      await this.putToS3(storageKey, params.buffer, params.mimeType);
      const publicUrl = env.S3_PUBLIC_BASE_URL
        ? `${env.S3_PUBLIC_BASE_URL}/${encodeS3Key(storageKey)}`
        : this.buildPresignedGetUrl(storageKey, 7 * 86400);
      return {
        storageKey,
        driver: 's3',
        publicUrl,
        sizeBytes: params.buffer.length,
        sanitizedFilename: check.sanitizedFilename,
      };
    }

    await fs.promises.mkdir(env.UPLOADS_DIR, { recursive: true });
    const targetPath = path.join(env.UPLOADS_DIR, storageKey);
    const tmpPath = `${targetPath}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmpPath, params.buffer, { mode: 0o600 });
    await fs.promises.rename(tmpPath, targetPath);

    return {
      storageKey,
      driver: 'local',
      publicUrl: `/api/public/uploads/${encodeURIComponent(storageKey)}`,
      sizeBytes: params.buffer.length,
      sanitizedFilename: check.sanitizedFilename,
    };
  }

  public async deleteObject(storageKey: string, driver: StorageDriverId): Promise<void> {
    if (!/^[A-Za-z0-9._-]+$/.test(storageKey)) return;
    if (driver === 's3' && this.isS3Configured()) {
      await this.deleteFromS3(storageKey).catch(() => undefined);
      return;
    }
    const localPath = path.join(env.UPLOADS_DIR, storageKey);
    await fs.promises.unlink(localPath).catch(() => undefined);
  }

  public resolveLocalFilePath(storageKey: string): string | null {
    if (!/^[A-Za-z0-9._-]+$/.test(storageKey)) return null;
    const candidate = path.resolve(env.UPLOADS_DIR, storageKey);
    if (!candidate.startsWith(path.resolve(env.UPLOADS_DIR))) return null;
    return fs.existsSync(candidate) ? candidate : null;
  }

  // ==========================================================================
  // NATIVE AWS SIGNATURE V4 (CLOUDFLARE R2 / AWS S3 / MINIO / SUPABASE)
  // ==========================================================================
  private async putToS3(key: string, body: Buffer, contentType: string): Promise<void> {
    const endpointUrl = new URL(env.S3_ENDPOINT);
    const canonicalUri = `${endpointUrl.pathname.replace(/\/+$/, '')}/${encodeURIComponent(env.S3_BUCKET)}/${encodeS3Key(key)}`;
    const { amzDate, dateStamp } = formatAmzDates();
    const payloadHash = sha256Hex(body);
    const host = endpointUrl.host;

    const canonicalHeaders =
      `content-type:${contentType}\n` +
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = ['PUT', canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

    const credentialScope = `${dateStamp}/${env.S3_REGION}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = deriveAwsSigningKey(env.S3_SECRET_ACCESS_KEY, dateStamp, env.S3_REGION);
    const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
    const authorization = `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const res = await fetch(`${endpointUrl.origin}${canonicalUri}`, {
      method: 'PUT',
      headers: {
        Authorization: authorization,
        'Content-Type': contentType,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`S3/R2 PUT failed with HTTP ${res.status}`);
    }
  }

  private async deleteFromS3(key: string): Promise<void> {
    const endpointUrl = new URL(env.S3_ENDPOINT);
    const canonicalUri = `${endpointUrl.pathname.replace(/\/+$/, '')}/${encodeURIComponent(env.S3_BUCKET)}/${encodeS3Key(key)}`;
    const { amzDate, dateStamp } = formatAmzDates();
    const emptyHash = sha256Hex('');
    const host = endpointUrl.host;

    const canonicalHeaders =
      `host:${host}\n` + `x-amz-content-sha256:${emptyHash}\n` + `x-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = ['DELETE', canonicalUri, '', canonicalHeaders, signedHeaders, emptyHash].join('\n');

    const credentialScope = `${dateStamp}/${env.S3_REGION}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = deriveAwsSigningKey(env.S3_SECRET_ACCESS_KEY, dateStamp, env.S3_REGION);
    const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
    const authorization = `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    await fetch(`${endpointUrl.origin}${canonicalUri}`, {
      method: 'DELETE',
      headers: {
        Authorization: authorization,
        'x-amz-content-sha256': emptyHash,
        'x-amz-date': amzDate,
      },
      signal: AbortSignal.timeout(10000),
    });
  }

  public buildPresignedGetUrl(key: string, expiresInSeconds = 3600): string {
    const endpointUrl = new URL(env.S3_ENDPOINT);
    const canonicalUri = `${endpointUrl.pathname.replace(/\/+$/, '')}/${encodeURIComponent(env.S3_BUCKET)}/${encodeS3Key(key)}`;
    const { amzDate, dateStamp } = formatAmzDates();
    const credentialScope = `${dateStamp}/${env.S3_REGION}/s3/aws4_request`;

    const params = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${env.S3_ACCESS_KEY_ID}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(Math.min(604800, Math.max(60, expiresInSeconds))),
      'X-Amz-SignedHeaders': 'host',
    });
    params.sort();
    const canonicalQuery = params.toString();
    const canonicalRequest = [
      'GET',
      canonicalUri,
      canonicalQuery,
      `host:${endpointUrl.host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signingKey = deriveAwsSigningKey(env.S3_SECRET_ACCESS_KEY, dateStamp, env.S3_REGION);
    const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

    return `${endpointUrl.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }
}

export const storageService = new ObjectStorageService();
