import type { PaymentEnvironment, ProviderCatalogEntry } from '../types';
import {
  assertRequiredFields,
  getHeaderValue,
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

const MKESH_CATALOG: ProviderCatalogEntry = {
  id: 'mkesh',
  name: 'Tmcel mKesh Merchant',
  shortName: 'mKesh',
  category: 'mobile_money',
  description:
    'Recebimentos móveis comerciais diretamente na conta mKesh do estabelecimento junto da Tmcel.',
  authFlows: ['api_credentials'],
  supportsWebhooks: true,
  supportsPolling: true,
  supportsRefunds: false,
  supportsPartialRefunds: false,
  supportedCurrencies: ['MZN'],
  approvedEnvironments: {
    sandbox: 'https://sandbox.mkesh.co.mz',
    production: 'https://api.mkesh.co.mz',
  },
  fields: [
    {
      key: 'merchantId',
      label: 'Merchant ID',
      type: 'text',
      required: true,
      placeholder: 'Código comercial mKesh',
      helpText: 'Identificador oficial da conta comercial Tmcel.',
    },
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      placeholder: 'Chave API mKesh',
      helpText: 'Guardada cifrada exclusivamente no backend.',
    },
    {
      key: 'webhookSecret',
      label: 'Segredo de Webhook (HMAC)',
      type: 'password',
      required: false,
      placeholder: 'Segredo partilhado para validar callbacks',
      helpText: 'Verificado via assinatura HMAC-SHA256.',
    },
  ],
  documentationNote:
    'A confirmação automática requer habilitação prévia da conta comercial na plataforma Tmcel mKesh.',
  securityNote:
    'Nunca introduza PIN financeiro nem credenciais pessoais da carteira.',
  logoKey: 'mkesh',
};

export class MkeshAdapter implements PaymentProviderAdapter {
  public readonly id = 'mkesh' as const;
  public readonly catalog = MKESH_CATALOG;

  public validateCredentialsInput(credentials: Record<string, string>): void {
    assertRequiredFields(this.catalog, credentials);
  }

  public async testConnection(
    environment: PaymentEnvironment,
    credentials: Record<string, string>,
  ): Promise<ConnectionTestResult> {
    this.validateCredentialsInput(credentials);
    return {
      ok: false,
      status: 'pending_verification',
      testStatus: 'pending_verification',
      message: `Credenciais mKesh guardadas cifradas (${environment}). O estado só passará a Conectado após validação real junto da API parceira Tmcel.`,
    };
  }

  public async initiateCharge(_input: ChargeRequestInput): Promise<ChargeRequestResult> {
    return {
      status: 'under_review',
      providerRawStatus: 'PARTNER_APPROVAL_REQUIRED',
      failureCode: 'provider_pending_activation',
      failureMessage:
        'A cobrança automática mKesh depende da ativação oficial pela Tmcel. Valide o comprovativo manualmente se necessário.',
    };
  }

  public async queryTransactionStatus(_input: StatusQueryInput): Promise<StatusQueryResult> {
    return {
      status: 'under_review',
      providerRawStatus: 'PARTNER_APPROVAL_REQUIRED',
      failureMessage: 'Consulta automática mKesh pendente de ativação oficial.',
    };
  }

  public async requestRefund(_input: RefundRequestInput): Promise<RefundRequestResult> {
    return {
      status: 'under_review',
      message: 'Reembolso automático não disponível para mKesh. Processe diretamente com o operador.',
    };
  }

  public verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const sig = getHeaderValue(input.headers, 'x-mkesh-signature') ?? getHeaderValue(input.headers, 'x-signature');
    const valid = verifyHmacSignature(input.rawBody, sig, input.webhookSecret);
    if (!valid) {
      return { valid: false, reason: 'Assinatura HMAC mKesh ausente ou inválida.' };
    }
    const b = input.parsedBody;
    const rawStatus = String(b.status ?? '').toLowerCase();
    const mappedStatus =
      rawStatus === 'confirmed' || rawStatus === 'paid' || rawStatus === 'completed'
        ? 'confirmed'
        : rawStatus === 'declined' || rawStatus === 'failed'
          ? 'declined'
          : 'pending';

    return {
      valid: true,
      externalEventId: String(b.eventId ?? b.id ?? ''),
      externalTransactionId: b.transactionId ? String(b.transactionId) : undefined,
      reference: b.reference ? String(b.reference) : undefined,
      amount: Number(b.amount ?? 0),
      currency: String(b.currency ?? 'MZN'),
      recipientAccountRef: b.merchantId ? String(b.merchantId) : undefined,
      providerStatus: rawStatus,
      mappedStatus,
      requiresRequery: true,
    };
  }
}
