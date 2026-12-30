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

const BANK_GATEWAY_CATALOG: ProviderCatalogEntry = {
  id: 'bank_gateway',
  name: 'Gateway Bancário / TPA',
  shortName: 'Banco / TPA',
  category: 'bank_gateway',
  description:
    'Conector estruturado para bancos e adquirentes licenciados (cartão, referência bancária ou autorização OAuth da organização).',
  authFlows: ['oauth', 'api_credentials'],
  supportsWebhooks: true,
  supportsPolling: true,
  supportsRefunds: true,
  supportsPartialRefunds: true,
  supportedCurrencies: ['MZN', 'ZAR', 'USD', 'EUR'],
  approvedEnvironments: {
    sandbox: 'https://sandbox.gateway-aprovado.exemplo',
    production: 'https://api.gateway-aprovado.exemplo',
  },
  fields: [
    {
      key: 'merchantId',
      label: 'Merchant ID / Código de Comerciante',
      type: 'text',
      required: true,
      placeholder: 'ID atribuído pelo banco adquirente',
      helpText: 'Identifica a conta bancária destinatária dos fundos.',
    },
    {
      key: 'clientId',
      label: 'Client ID',
      type: 'text',
      required: true,
      placeholder: 'Client ID OAuth ou API',
      helpText: 'Identificador da aplicação bancária do estabelecimento.',
    },
    {
      key: 'clientSecret',
      label: 'Client Secret',
      type: 'password',
      required: true,
      placeholder: 'Client Secret cifrado no servidor',
      helpText: 'Nunca enviado ao browser nem guardado em localStorage.',
    },
    {
      key: 'webhookSecret',
      label: 'Segredo de Webhook (HMAC)',
      type: 'password',
      required: false,
      placeholder: 'Chave de assinatura do adquirente',
      helpText: 'Permite validar notificações de liquidação e estorno.',
    },
  ],
  documentationNote:
    'Suporta autorização OAuth da organização ou credenciais API oficiais fornecidas pelo banco adquirente aprovado.',
  securityNote:
    'Não são permitidos endpoints personalizados nem credenciais de acesso ao internet banking.',
  logoKey: 'bank_gateway',
};

const CUSTOM_APPROVED_CATALOG: ProviderCatalogEntry = {
  id: 'custom_approved',
  name: 'Fornecedores Aprovados',
  shortName: 'Parceiro',
  category: 'approved_partner',
  description:
    'Extensão para novos processadores comerciais aprovados pela plataforma sem alterar a lógica central de vendas.',
  authFlows: ['oauth', 'api_credentials'],
  supportsWebhooks: true,
  supportsPolling: true,
  supportsRefunds: true,
  supportsPartialRefunds: true,
  supportedCurrencies: ['MZN', 'ZAR', 'USD', 'EUR', 'AOA'],
  approvedEnvironments: {
    sandbox: 'https://sandbox.parceiro-aprovado.exemplo',
    production: 'https://api.parceiro-aprovado.exemplo',
  },
  fields: [
    {
      key: 'merchantId',
      label: 'Merchant ID',
      type: 'text',
      required: true,
      placeholder: 'Identificador do estabelecimento',
      helpText: 'Conta destinatária no fornecedor aprovado.',
    },
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      placeholder: 'Chave API oficial',
      helpText: 'Armazenada exclusivamente no cofre cifrado do backend.',
    },
    {
      key: 'webhookSecret',
      label: 'Segredo de Webhook (HMAC)',
      type: 'password',
      required: false,
      placeholder: 'Segredo de verificação',
      helpText: 'Garante autenticidade e prevenção de notificações falsas.',
    },
  ],
  documentationNote:
    'Adicione novos conectores registando um adapter em server/payments/adapters/registry.ts.',
  securityNote:
    'Apenas hosts previamente aprovados pela equipa da plataforma são autorizados no backend.',
  logoKey: 'custom_approved',
};

export class GenericApprovedAdapter implements PaymentProviderAdapter {
  public readonly id: 'bank_gateway' | 'custom_approved';
  public readonly catalog: ProviderCatalogEntry;

  constructor(id: 'bank_gateway' | 'custom_approved') {
    this.id = id;
    this.catalog = id === 'bank_gateway' ? BANK_GATEWAY_CATALOG : CUSTOM_APPROVED_CATALOG;
  }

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
      message: `Configuração de ${this.catalog.shortName} cifrada com sucesso (${environment}). Para passar a Conectado, associe o conector específico aprovado ao seu banco ou parceiro.`,
    };
  }

  public async initiateCharge(_input: ChargeRequestInput): Promise<ChargeRequestResult> {
    return {
      status: 'under_review',
      providerRawStatus: 'ADAPTER_PENDING_CERTIFICATION',
      failureCode: 'provider_pending_activation',
      failureMessage: `Conector ${this.catalog.shortName} requer ativação do endpoint oficial certificado antes de iniciar cobranças automáticas.`,
    };
  }

  public async queryTransactionStatus(_input: StatusQueryInput): Promise<StatusQueryResult> {
    return {
      status: 'under_review',
      providerRawStatus: 'ADAPTER_PENDING_CERTIFICATION',
    };
  }

  public async requestRefund(_input: RefundRequestInput): Promise<RefundRequestResult> {
    return {
      status: 'under_review',
      message: `Solicitação de reembolso para ${this.catalog.shortName} colocada em análise manual.`,
    };
  }

  public verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const sig = getHeaderValue(input.headers, 'x-signature');
    const valid = verifyHmacSignature(input.rawBody, sig, input.webhookSecret);
    if (!valid) {
      return { valid: false, reason: `Assinatura HMAC ${this.catalog.shortName} ausente ou inválida.` };
    }
    const b = input.parsedBody;
    const rawStatus = String(b.status ?? '').toLowerCase();
    const mappedStatus =
      rawStatus === 'confirmed' || rawStatus === 'paid' || rawStatus === 'completed'
        ? 'confirmed'
        : rawStatus === 'declined' || rawStatus === 'failed'
          ? 'declined'
          : rawStatus === 'refunded'
            ? 'refunded'
            : rawStatus === 'reversed'
              ? 'reversed'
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
      requiresRequery: false,
    };
  }
}
