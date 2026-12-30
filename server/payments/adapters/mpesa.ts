import crypto from 'crypto';
import type { PaymentEnvironment, ProviderCatalogEntry } from '../types';
import {
  assertRequiredFields,
  getHeaderValue,
  safeApprovedFetch,
  verifyHmacSignature,
  type ChargeRequestInput,
  type ChargeRequestResult,
  type ConnectionTestResult,
  type PaymentProviderAdapter,
  type RefundRequestInput,
  type RefundRequestResult,
  type StatusQueryInput,
  type StatusQueryResult,
  type WebhookVerificationInput,
  type WebhookVerificationResult,
} from './base';

const MPESA_CATALOG: ProviderCatalogEntry = {
  id: 'mpesa',
  name: 'Vodacom M-Pesa Moçambique',
  shortName: 'M-Pesa',
  category: 'mobile_money',
  description:
    'Recebimentos C2B diretamente na conta comercial M-Pesa do estabelecimento através da OpenAPI oficial da Vodacom Moçambique.',
  authFlows: ['api_credentials'],
  supportsWebhooks: true,
  supportsPolling: true,
  supportsRefunds: true,
  supportsPartialRefunds: false,
  supportedCurrencies: ['MZN'],
  approvedEnvironments: {
    sandbox: 'https://api.sandbox.vm.co.mz:18352',
    production: 'https://api.vm.co.mz:18352',
  },
  fields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      placeholder: 'Chave API emitida pelo portal Vodacom M-Pesa',
      helpText: 'Obtida no portal de programadores M-Pesa da conta do comerciante.',
    },
    {
      key: 'publicKey',
      label: 'Public Key (RSA Base64)',
      type: 'textarea',
      required: true,
      placeholder: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...',
      helpText: 'Chave pública RSA oficial fornecida para cifrar o token Bearer.',
    },
    {
      key: 'serviceProviderCode',
      label: 'Service Provider Code',
      type: 'text',
      required: true,
      placeholder: 'Ex: 171717 (sandbox) ou código comercial',
      helpText: 'Identificador comercial destinatário dos fundos.',
    },
    {
      key: 'webhookSecret',
      label: 'Segredo de Webhook (HMAC)',
      type: 'password',
      required: false,
      placeholder: 'Segredo partilhado para validar notificações',
      helpText: 'Utilizado para verificar a assinatura HMAC-SHA256 das notificações.',
    },
  ],
  documentationNote:
    'Utiliza a especificação OpenAPI oficial (C2B Single Stage, Query Transaction Status e Reversal).',
  securityNote:
    'Nunca introduza PIN do agente, palavra-passe da carteira ou credenciais pessoais.',
  logoKey: 'mpesa',
};

function buildMpesaBearerToken(apiKey: string, publicKeyBase64: string): string {
  const cleaned = publicKeyBase64
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const pem = `-----BEGIN PUBLIC KEY-----\n${cleaned.match(/.{1,64}/g)?.join('\n') ?? cleaned}\n-----END PUBLIC KEY-----`;
  const encrypted = crypto.publicEncrypt(
    { key: pem, padding: crypto.constants.RSA_PKCS1_PADDING },
    Buffer.from(apiKey.trim(), 'utf8'),
  );
  return encrypted.toString('base64');
}

export class MpesaAdapter implements PaymentProviderAdapter {
  public readonly id = 'mpesa' as const;
  public readonly catalog = MPESA_CATALOG;

  public validateCredentialsInput(credentials: Record<string, string>): void {
    assertRequiredFields(this.catalog, credentials);
  }

  public async testConnection(
    environment: PaymentEnvironment,
    credentials: Record<string, string>,
  ): Promise<ConnectionTestResult> {
    try {
      this.validateCredentialsInput(credentials);
      const token = buildMpesaBearerToken(credentials.apiKey, credentials.publicKey);
      const baseUrl = this.catalog.approvedEnvironments[environment];
      const path = `/ipg/v1x/queryTransactionStatus/?input_QueryReference=PING000&input_ServiceProviderCode=${encodeURIComponent(credentials.serviceProviderCode.trim())}&input_ThirdPartyReference=PING000`;

      const res = await safeApprovedFetch(baseUrl, path, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Origin: '*',
        },
        timeoutMs: 8000,
      });

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: 'invalid_credentials',
          testStatus: 'invalid_credentials',
          message: `A API oficial M-Pesa (${environment}) recusou as credenciais fornecidas (HTTP ${res.status}).`,
        };
      }

      if (res.ok || res.status === 400 || res.status === 404) {
        return {
          ok: true,
          status: 'connected',
          testStatus: 'ok',
          message: `Comunicação autenticada com o endpoint oficial M-Pesa (${environment}) concluída.`,
        };
      }

      return {
        ok: false,
        status: 'error',
        testStatus: 'error',
        message: `O endpoint oficial M-Pesa respondeu com HTTP ${res.status}. Confirme as credenciais e o estado do serviço.`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido';
      if (msg.toLowerCase().includes('pem') || msg.toLowerCase().includes('key') || msg.toLowerCase().includes('asn1')) {
        return {
          ok: false,
          status: 'invalid_credentials',
          testStatus: 'invalid_credentials',
          message: 'A Public Key RSA fornecida não é válida. Copie a chave oficial em Base64 do portal Vodacom M-Pesa.',
        };
      }
      return {
        ok: false,
        status: 'error',
        testStatus: 'unreachable',
        message: `Não foi possível contactar o servidor oficial M-Pesa (${environment}). Nenhum estado conectado foi simulado.`,
      };
    }
  }

  public async initiateCharge(input: ChargeRequestInput): Promise<ChargeRequestResult> {
    try {
      const token = buildMpesaBearerToken(input.credentials.apiKey, input.credentials.publicKey);
      const baseUrl = this.catalog.approvedEnvironments[input.environment];
      const payload = {
        input_TransactionReference: input.intent.reference,
        input_CustomerMSISDN: (input.intent.customerPhone || '').replace(/\D+/g, ''),
        input_Amount: input.intent.amount.toFixed(2),
        input_ThirdPartyReference: input.intent.idempotencyKey.slice(0, 20),
        input_ServiceProviderCode: input.credentials.serviceProviderCode.trim(),
      };

      const res = await safeApprovedFetch(baseUrl, '/ipg/v1x/c2bPayment/singleStage/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Origin: '*',
        },
        body: JSON.stringify(payload),
        timeoutMs: 12000,
      });

      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const code = String(body.output_ResponseCode ?? '');
      const extId = body.output_TransactionID ? String(body.output_TransactionID) : undefined;

      if (res.status === 401 || res.status === 403) {
        return {
          status: 'declined',
          providerRawStatus: `HTTP_${res.status}`,
          failureCode: 'invalid_credentials',
          failureMessage: 'Credenciais M-Pesa inválidas ou expiradas.',
        };
      }

      if (res.ok && (code === 'INS-0' || code === 'INS-1' || code === 'INS-2')) {
        // Rule 4: NEVER treat initial charge response as confirmed without server re-query / webhook!
        return {
          status: 'pending',
          externalTransactionId: extId,
          providerRawStatus: code,
        };
      }

      if (code === 'INS-9' || res.status === 504 || res.status === 408) {
        return {
          status: 'under_review',
          externalTransactionId: extId,
          providerRawStatus: code || `HTTP_${res.status}`,
          failureCode: 'timeout',
          failureMessage: 'Tempo limite excedido. O estado será consultado novamente para evitar cobrança duplicada.',
        };
      }

      return {
        status: 'declined',
        externalTransactionId: extId,
        providerRawStatus: code || `HTTP_${res.status}`,
        failureCode: code || `HTTP_${res.status}`,
        failureMessage: String(body.output_ResponseDesc ?? 'Cobrança recusada pelo M-Pesa.'),
      };
    } catch {
      // Unknown network outcome -> MUST be under_review, never immediate failed duplicate risk
      return {
        status: 'under_review',
        failureCode: 'network_timeout',
        failureMessage: 'Resposta incerta do M-Pesa. A transação ficou em análise para consulta automática de estado.',
      };
    }
  }

  public async queryTransactionStatus(input: StatusQueryInput): Promise<StatusQueryResult> {
    try {
      const token = buildMpesaBearerToken(input.credentials.apiKey, input.credentials.publicKey);
      const baseUrl = this.catalog.approvedEnvironments[input.environment];
      const ref = input.intent.externalTransactionId || input.intent.reference;
      const path = `/ipg/v1x/queryTransactionStatus/?input_QueryReference=${encodeURIComponent(ref)}&input_ServiceProviderCode=${encodeURIComponent(input.credentials.serviceProviderCode.trim())}&input_ThirdPartyReference=${encodeURIComponent(input.intent.idempotencyKey.slice(0, 20))}`;

      const res = await safeApprovedFetch(baseUrl, path, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Origin: '*',
        },
        timeoutMs: 8000,
      });

      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const txStatus = String(body.output_ResponseTransactionStatus ?? '').toLowerCase();
      const code = String(body.output_ResponseCode ?? '');

      if (res.ok && txStatus === 'completed') {
        return {
          status: 'confirmed',
          externalTransactionId: input.intent.externalTransactionId,
          providerRawStatus: 'completed',
        };
      }
      if (txStatus === 'failed' || txStatus === 'rejected') {
        return { status: 'declined', providerRawStatus: txStatus };
      }
      if (txStatus === 'cancelled') {
        return { status: 'cancelled', providerRawStatus: txStatus };
      }
      if (txStatus === 'expired') {
        return { status: 'expired', providerRawStatus: txStatus };
      }
      if (txStatus === 'reversed') {
        return { status: 'reversed', providerRawStatus: txStatus };
      }
      return {
        status: 'pending',
        providerRawStatus: txStatus || code || `HTTP_${res.status}`,
      };
    } catch {
      return {
        status: 'under_review',
        failureCode: 'query_timeout',
        failureMessage: 'Não foi possível confirmar o estado junto do M-Pesa neste momento.',
      };
    }
  }

  public async requestRefund(input: RefundRequestInput): Promise<RefundRequestResult> {
    if (!input.intent.externalTransactionId) {
      return {
        status: 'under_review',
        message: 'Sem identificador externo M-Pesa para reversão automática.',
      };
    }
    try {
      const token = buildMpesaBearerToken(input.credentials.apiKey, input.credentials.publicKey);
      const baseUrl = this.catalog.approvedEnvironments[input.environment];
      const res = await safeApprovedFetch(baseUrl, '/ipg/v1x/reversal/', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          Origin: '*',
        },
        body: JSON.stringify({
          input_ReversalAmount: input.amount.toFixed(2),
          input_TransactionID: input.intent.externalTransactionId,
          input_ThirdPartyReference: input.intent.reference,
          input_ServiceProviderCode: input.credentials.serviceProviderCode.trim(),
        }),
        timeoutMs: 10000,
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const code = String(body.output_ResponseCode ?? '');
      if (res.ok && code === 'INS-0') {
        return {
          status: 'confirmed',
          externalRefundId: body.output_TransactionID ? String(body.output_TransactionID) : undefined,
          message: 'Reversão confirmada pelo M-Pesa.',
        };
      }
      return {
        status: 'under_review',
        message: String(body.output_ResponseDesc ?? `Reversão pendente de análise (${code || res.status}).`),
      };
    } catch {
      return {
        status: 'under_review',
        message: 'Falha de rede ao solicitar reversão M-Pesa. Reconsulte antes de repetir.',
      };
    }
  }

  public verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const sig = getHeaderValue(input.headers, 'x-mpesa-signature') ?? getHeaderValue(input.headers, 'x-signature');
    const valid = verifyHmacSignature(input.rawBody, sig, input.webhookSecret);
    if (!valid) {
      return { valid: false, reason: 'Assinatura HMAC M-Pesa ausente ou inválida.' };
    }
    const b = input.parsedBody;
    const rawStatus = String(b.status ?? b.output_ResponseTransactionStatus ?? '').toLowerCase();
    let mappedStatus: WebhookVerificationResult['mappedStatus'] = 'pending';
    if (rawStatus === 'completed' || rawStatus === 'confirmed' || rawStatus === 'paid') mappedStatus = 'confirmed';
    else if (rawStatus === 'declined' || rawStatus === 'failed' || rawStatus === 'rejected') mappedStatus = 'declined';
    else if (rawStatus === 'expired') mappedStatus = 'expired';
    else if (rawStatus === 'cancelled') mappedStatus = 'cancelled';
    else if (rawStatus === 'reversed') mappedStatus = 'reversed';

    return {
      valid: true,
      externalEventId: String(b.eventId ?? b.id ?? ''),
      externalTransactionId: b.transactionId ? String(b.transactionId) : b.output_TransactionID ? String(b.output_TransactionID) : undefined,
      reference: b.reference ? String(b.reference) : b.input_TransactionReference ? String(b.input_TransactionReference) : undefined,
      amount: typeof b.amount === 'number' ? b.amount : Number(b.amount ?? b.input_Amount ?? 0),
      currency: String(b.currency ?? 'MZN'),
      recipientAccountRef: b.serviceProviderCode ? String(b.serviceProviderCode) : undefined,
      providerStatus: rawStatus,
      mappedStatus,
      feeAmount: typeof b.feeAmount === 'number' ? b.feeAmount : undefined,
      requiresRequery: true,
    };
  }
}
