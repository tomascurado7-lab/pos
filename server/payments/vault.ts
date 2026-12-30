import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { SecretMetadata } from './types';

interface VaultEnvelope {
  id: string;
  orgId: string;
  connectionId: string;
  iv: string;
  authTag: string;
  ciphertext: string;
  keyVersion: number;
  configuredFields: string[];
  maskedPreviews: Record<string, string>;
  rotatedAt?: string;
  revokedAt?: string;
  updatedAt: string;
}

export class PaymentSecretVault {
  private readonly key: Buffer;
  private readonly filePath: string | null;
  private envelopes = new Map<string, VaultEnvelope>();

  constructor(options?: { masterKey?: string; filePath?: string | null }) {
    const rawKey = options?.masterKey ?? process.env.PAYMENT_VAULT_KEY ?? '';
    const keySource = rawKey.trim().length > 0 ? rawKey.trim() : crypto.randomBytes(32).toString('hex');
    this.key = crypto.createHash('sha256').update(keySource).digest();
    this.filePath =
      options?.filePath === undefined
        ? path.resolve(process.cwd(), '.vault', 'payment_secrets.json')
        : options.filePath;
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as VaultEnvelope[];
      if (Array.isArray(parsed)) {
        for (const env of parsed) {
          this.envelopes.set(env.id, env);
        }
      }
    } catch {
      // Keep clean empty map if file is unreadable
    }
  }

  private persistToDisk(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(this.envelopes.values()), null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmp, this.filePath);
  }

  private maskValue(val: string): string {
    const clean = val.trim();
    if (!clean) return '';
    if (clean.length <= 6) return '••••••';
    return `${clean.slice(0, 2)}••••${clean.slice(-4)}`;
  }

  public storeSecret(
    orgId: string,
    connectionId: string,
    credentials: Record<string, string>,
    existingRefId?: string,
  ): { secretRefId: string; meta: SecretMetadata } {
    const now = new Date().toISOString();
    const existing = existingRefId ? this.envelopes.get(existingRefId) : undefined;
    if (existing && existing.orgId !== orgId) {
      throw new Error('Isolamento de segredos violado.');
    }

    const secretRefId = existing?.id ?? `sec_${crypto.randomBytes(12).toString('hex')}`;
    const keyVersion = existing ? existing.keyVersion + 1 : 1;

    // Clean only non-empty string credentials
    const cleanCreds: Record<string, string> = {};
    const maskedPreviews: Record<string, string> = {};
    for (const [k, v] of Object.entries(credentials)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        const trimmed = v.trim();
        cleanCreds[k] = trimmed;
        maskedPreviews[k] = this.maskValue(trimmed);
      }
    }

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const plaintext = JSON.stringify(cleanCreds);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const envelope: VaultEnvelope = {
      id: secretRefId,
      orgId,
      connectionId,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
      keyVersion,
      configuredFields: Object.keys(cleanCreds).sort(),
      maskedPreviews,
      rotatedAt: existing ? now : undefined,
      revokedAt: undefined,
      updatedAt: now,
    };

    this.envelopes.set(secretRefId, envelope);
    this.persistToDisk();

    return {
      secretRefId,
      meta: {
        hasCredentials: envelope.configuredFields.length > 0,
        configuredFields: envelope.configuredFields,
        maskedPreviews: envelope.maskedPreviews,
        keyVersion: envelope.keyVersion,
        rotatedAt: envelope.rotatedAt,
      },
    };
  }

  public readSecret(orgId: string, secretRefId: string): Record<string, string> | null {
    const env = this.envelopes.get(secretRefId);
    if (!env || env.orgId !== orgId || env.revokedAt) return null;

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(env.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(env.authTag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(env.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as Record<string, string>;
  }

  public revokeSecret(orgId: string, secretRefId?: string): SecretMetadata {
    const now = new Date().toISOString();
    if (!secretRefId) {
      return {
        hasCredentials: false,
        configuredFields: [],
        maskedPreviews: {},
        keyVersion: 0,
        revokedAt: now,
      };
    }
    const env = this.envelopes.get(secretRefId);
    if (!env || env.orgId !== orgId) {
      return {
        hasCredentials: false,
        configuredFields: [],
        maskedPreviews: {},
        keyVersion: 0,
        revokedAt: now,
      };
    }
    env.ciphertext = '';
    env.iv = '';
    env.authTag = '';
    env.configuredFields = [];
    env.maskedPreviews = {};
    env.revokedAt = now;
    env.updatedAt = now;
    this.envelopes.set(secretRefId, env);
    this.persistToDisk();

    return {
      hasCredentials: false,
      configuredFields: [],
      maskedPreviews: {},
      keyVersion: env.keyVersion,
      revokedAt: now,
    };
  }

  public getMetadata(orgId: string, secretRefId?: string): SecretMetadata {
    if (!secretRefId) {
      return { hasCredentials: false, configuredFields: [], maskedPreviews: {}, keyVersion: 0 };
    }
    const env = this.envelopes.get(secretRefId);
    if (!env || env.orgId !== orgId || env.revokedAt) {
      return {
        hasCredentials: false,
        configuredFields: [],
        maskedPreviews: {},
        keyVersion: env?.keyVersion ?? 0,
        revokedAt: env?.revokedAt,
      };
    }
    return {
      hasCredentials: env.configuredFields.length > 0,
      configuredFields: [...env.configuredFields],
      maskedPreviews: { ...env.maskedPreviews },
      keyVersion: env.keyVersion,
      rotatedAt: env.rotatedAt,
    };
  }
}
