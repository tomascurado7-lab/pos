import crypto from 'crypto';
import type {
  PaymentEnvironment,
  PaymentIntent,
  PaymentIntentStatus,
  PaymentProviderId,
  ProviderCatalogEntry,
} from '../types';
import { PaymentError } from '../types';

export interface ConnectionTestResult {
  ok: boolean;
  status: 'connected' | 'invalid_credentials' | 'pending_verification' | 'error';
  testStatus: 'ok' | 'invalid_credentials' | 'unreachable' | 'pending_verification' | 'error';
  message: string;
}

export interface ChargeRequestInput {
  intent: PaymentIntent;
  environment: PaymentEnvironment;
  credentials: Record<string, string>;
  callbackUrl: string;
}

export interface ChargeRequestResult {
  /** NEVER return 'confirmed' from initial charge initiation! */
  status: 'pending' | 'declined' | 'under_review';
  externalTransactionId?: string;
  providerRawStatus?: string;
  failureCode?: string;
  failureMessage?: string;
}

export interface StatusQueryInput {
  intent: PaymentIntent;
  environment: PaymentEnvironment;
  credentials: Record<string, string>;
}

export interface StatusQueryResult {
  status: PaymentIntentStatus;
  externalTransactionId?: string;
  providerRawStatus?: string;
  feeAmount?: number;
  failureCode?: string;
  failureMessage?: string;
}

export interface RefundRequestInput {
  intent: PaymentIntent;
  amount: number;
  reason: string;
  environment: PaymentEnvironment;
  credentials: Record<string, string>;
}

export interface RefundRequestResult {
  status: 'pending' | 'confirmed' | 'declined' | 'under_review';
  externalRefundId?: string;
  message: string;
}

export interface WebhookVerificationInput {
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
  parsedBody: Record<string, unknown>;
  webhookSecret?: string;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: string;
  externalEventId?: string;
  externalTransactionId?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  recipientAccountRef?: string;
  providerStatus?: string;
  mappedStatus?: PaymentIntentStatus;
  feeAmount?: number;
  requiresRequery?: boolean;
}

export interface PaymentProviderAdapter {
  readonly id: PaymentProviderId;
  readonly catalog: ProviderCatalogEntry;
  validateCredentialsInput(credentials: Record<string, string>): void;
  testConnection(
    environment: PaymentEnvironment,
    credentials: Record<string, string>,
  ): Promise<ConnectionTestResult>;
  initiateCharge(input: ChargeRequestInput): Promise<ChargeRequestResult>;
  queryTransactionStatus(input: StatusQueryInput): Promise<StatusQueryResult>;
  requestRefund(input: RefundRequestInput): Promise<RefundRequestResult>;
  verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult;
}

const FORBIDDEN_CREDENTIAL_KEY_PATTERN =
  /(pin|wallet[_-]?pass|app[_-]?pass|login[_-]?pass|mpin|cvv|card[_-]?number|pan|otp|password)/i;

const FORBIDDEN_URL_KEY_PATTERN = /(endpoint|base[_-]?url|api[_-]?url|host|callback[_-]?host)/i;

/**
 * Blocks financial PINs, personal wallet passwords, and arbitrary endpoint overrides.
 */
export function assertNoForbiddenCredentialKeys(credentials: Record<string, string>): void {
  for (const key of Object.keys(credentials)) {
    if (FORBIDDEN_CREDENTIAL_KEY_PATTERN.test(key)) {
      throw new PaymentError(
        'FORBIDDEN_CREDENTIAL_FIELD',
        `O campo "${key}" não é permitido. Nunca introduza PIN financeiro, palavra-passe pessoal ou dados da carteira.`,
        400,
      );
    }
    if (FORBIDDEN_URL_KEY_PATTERN.test(key)) {
      throw new PaymentError(
        'ARBITRARY_ENDPOINT_FORBIDDEN',
        `Endpoints personalizados ("${key}") não são permitidos. Utilize apenas os ambientes aprovados pelo conector.`,
        400,
      );
    }
  }
}

export function assertRequiredFields(
  catalog: ProviderCatalogEntry,
  credentials: Record<string, string>,
): void {
  assertNoForbiddenCredentialKeys(credentials);
  for (const field of catalog.fields) {
    if (field.required && (!credentials[field.key] || !credentials[field.key].trim())) {
      throw new PaymentError(
        'MISSING_REQUIRED_FIELD',
        `O campo obrigatório "${field.label}" está em falta para ${catalog.name}.`,
        400,
      );
    }
  }
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) {
      return true;
    }
  }
  return false;
}

/**
 * Strictly validates that outbound provider calls hit ONLY the connector's approved origin.
 */
export async function safeApprovedFetch(
  approvedBaseUrl: string,
  relativePath: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const base = new URL(approvedBaseUrl);
  if (base.protocol !== 'https:' && base.protocol !== 'http:') {
    throw new PaymentError('INVALID_PROTOCOL', 'Protocolo de fornecedor inválido.', 500);
  }
  if (isBlockedHost(base.hostname)) {
    throw new PaymentError('BLOCKED_HOST', 'Endereço de rede não permitido.', 500);
  }

  const target = new URL(relativePath, base);
  if (target.origin !== base.origin) {
    throw new PaymentError('ORIGIN_MISMATCH', 'Tentativa de redirecionamento fora do host aprovado.', 400);
  }

  const timeoutMs = init.timeoutMs ?? 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(target.toString(), {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function verifyHmacSignature(
  rawBody: string,
  providedSignature: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || !secret.trim() || !providedSignature || !providedSignature.trim()) {
    return false;
  }
  const cleanProvided = providedSignature.trim().replace(/^sha256=/i, '');
  const expected = crypto.createHmac('sha256', secret.trim()).update(rawBody, 'utf8').digest('hex');
  const bufA = Buffer.from(cleanProvided, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}
