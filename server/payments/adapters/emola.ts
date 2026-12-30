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

const EMOLA_CATALOG: ProviderCatalogEntry = {
  id: 'emola',
  name: 'Movitel e-Mola Business',
  shortName: 'e-Mola',
  category: 'mobile_money',
  description:
    'Integração comercial direta com a conta e-Mola da empresa para cobranças móveis e confirmação de liquidação.',
  authFlows: ['api_credentials'],
  supportsWebhooks: true,
  supportsPolling: true,
  supportsRefunds: false,
  supportsPartialRefunds: false,
  supportedCurrencies: ['MZN'],
  approvedEnvironments: {
    sandbox: 'https://sandbox.emola.movitel.co.mz',
    production: 'https://api.emola.movitel.co.mz',
  },
  fields: [
    {
      key: 'merchantId',
      label: 'Merchant ID',
      type: 'text',
      required: true,
      placeholder: 'Identificador comercial e-Mola',
      helpText: 'Fornecido no contrato empresarial Movitel e-Mola.',
    },
    {
      key: 'clientId',
      label: 'Client ID',
      type: 'text',
      required: true,
      placeholder: 'Client ID da API',
      helpText: 'Identificador da aplicação autorizada pela Movitel.',
    },
    {
      key: 'clientSecret',
      label: 'Client Secret',
      type: 'password',
      required: true,
      placeholder: 'Chave secreta da API',
      helpText: 'Guardada cifrada exclusivamente no backend.',
    },
    {
      key: 'webhookSecret',
      label: 'Segredo de Webhook (HMAC)',
      type: 'password',
      required: false,
      placeholder: 'Segredo para validar notificações recebidas',
      helpText: 'Utilizado na verificação de assinatura HMAC-SHA256.',
    },
  ],
  documentationNote:
    'A ativação real exige contrato comercial e credenciais de integração emitidas pela Movitel e-Mola.',
  securityNote:
    'Nunca introduza PIN da carteira e-Mola nem a palavra-passe pessoal da aplicação.',
  logoKey: 'emola',
};

export class EmolaAdapter implements PaymentProviderAdapter {
  public readonly id = 'emola' as const;
  public readonly catalog = EMOLA_CATALOG;

  public validateCredentialsInput(credentials: Record<string, string>): void {
    assertRequiredFields(this.catalog, credentials);
  }

  public async testConnection(
    environment: PaymentEnvironment,
    credentials: Record<string, string>,
  ): Promise<ConnectionTestResult> {
    this.validateCredentialsInput(credentials);
    // Honest boundary: e-Mola requires an approved Movitel B2B VPN/whitelist & partner onboarding.
    // Never mark as 'connected' without verifiable live handshake.
    return {
      ok: false,
      status: 'pending_verification',
      testStatus: 'pending_verification',
      message: `Credenciais e-Mola guardadas cifradas (${environment}). A validação em tempo real depende da ativação do acesso parceiro/whitelist junto da Movitel.`,
    };
  }

  public async initiateCharge(_input: ChargeRequestInput): Promise<ChargeRequestResult> {
    return {
      status: 'under_review',
      providerRawStatus: 'PARTNER_APPROVAL_REQUIRED',
      failureCode: 'provider_pending_activation',
      failureMessage:
        'A cobrança API automática e-Mola aguarda homologação de credenciais comerciais pela Movitel. Registe como confirmação manual após validar o comprovativo.',
    };
  }

  public async queryTransactionStatus(_input: StatusQueryInput): Promise<StatusQueryResult> {
    return {
      status: 'under_review',
      providerRawStatus: 'PARTNER_APPROVAL_REQUIRED',
      failureMessage: 'Consulta automática e-Mola pendente de credenciais oficiais ativas.',
    };
  }

  public async requestRefund(_input: RefundRequestInput): Promise<RefundRequestResult> {
    return {
      status: 'under_review',
      message: 'Reembolso automático não suportado pelo conector e-Mola. Execute o estorno no portal Movitel e registe no POS.',
    };
  }

  public verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const sig = getHeaderValue(input.headers, 'x-emola-signature') ?? getHeaderValue(input.headers, 'x-signature');
    const valid = verifyHmacSignature(input.rawBody, sig, input.webhookSecret);
    if (!valid) {
      return { valid: false, reason: 'Assinatura HMAC e-Mola ausente ou inválida.' };
    }
    const b = input.parsedBody;
    const rawStatus = String(b.status ?? '').toLowerCase();
    const mappedStatus =
      rawStatus === 'confirmed' || rawStatus === 'paid' || rawStatus === 'completed'
        ? 'confirmed'
        : rawStatus === 'declined' || rawStatus === 'failed'
          ? 'declined'
          : rawStatus === 'expired'
            ? 'expired'
            : rawStatus === 'cancelled'
              ? 'cancelled'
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
      feeAmount: typeof b.feeAmount === 'number' ? b.feeAmount : undefined,
      requiresRequery: true,
    };
  }
}
