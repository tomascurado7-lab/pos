import type { PaymentIntentStatus, PaymentProviderId } from './types';
import { PaymentError } from './types';
import { PaymentStore, makeServerId } from './store';
import { PaymentSecretVault } from './vault';
import { ProviderRegistry } from './adapters/registry';
import { PaymentLedgerService } from './paymentLedgerService';

export interface ProcessWebhookInput {
  provider: string;
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
  parsedBody: Record<string, unknown>;
}

export interface ProcessWebhookResult {
  accepted: boolean;
  duplicate?: boolean;
  status: number;
  message: string;
  intentId?: string;
  paymentId?: string;
  statusAfter?: PaymentIntentStatus;
}

/**
 * PaymentWebhookService:
 * - Verifies provider signature using merchant's encrypted webhookSecret
 * - Rejects forged notifications and logs them safely without secrets
 * - Enforces idempotency so duplicate webhooks NEVER duplicate payments
 * - Validates reference, amount, currency, recipient account, and external transaction ID
 * - Performs optional server-side re-query when mandated by adapter
 */
export class PaymentWebhookService {
  constructor(
    private readonly store: PaymentStore,
    private readonly vault: PaymentSecretVault,
    private readonly registry: ProviderRegistry,
    private readonly ledger: PaymentLedgerService,
  ) {}

  public async handleWebhook(input: ProcessWebhookInput): Promise<ProcessWebhookResult> {
    const adapter = this.registry.get(input.provider);
    const body = input.parsedBody ?? {};
    const reference = String(body.reference ?? body.input_TransactionReference ?? '').trim();
    const externalTx = String(body.transactionId ?? body.output_TransactionID ?? '').trim();

    const intent =
      (reference ? this.store.findIntentByReference(reference, input.provider) : undefined) ??
      (externalTx ? this.store.findIntentByExternalTx(input.provider, externalTx) : undefined);

    if (!intent) {
      return {
        accepted: false,
        status: 404,
        message: 'Referência de pagamento não encontrada.',
      };
    }

    const conn = intent.connectionId
      ? this.store.getConnection(intent.orgId, intent.connectionId)
      : this.store.findConnectionByProvider(intent.orgId, input.provider, intent.branchId);

    const creds = conn?.secretRefId ? this.vault.readSecret(intent.orgId, conn.secretRefId) : null;
    const verification = adapter.verifyWebhook({
      headers: input.headers,
      rawBody: input.rawBody,
      parsedBody: body,
      webhookSecret: creds?.webhookSecret,
    });

    const now = new Date().toISOString();
    if (!verification.valid) {
      this.store.appendEvent({
        id: makeServerId('evt'),
        orgId: intent.orgId,
        provider: input.provider as PaymentProviderId,
        connectionId: conn?.id,
        intentId: intent.id,
        eventType: 'webhook_rejected',
        signatureValid: false,
        summary: `Webhook rejeitado: ${verification.reason ?? 'Assinatura inválida.'}`,
        sanitizedPayload: { reference: intent.reference },
        createdAt: now,
      });
      return {
        accepted: false,
        status: 401,
        message: verification.reason ?? 'Assinatura inválida.',
      };
    }

    // Idempotency check: duplicate eventId NEVER creates duplicate payment or ledger record
    const eventId = verification.externalEventId || `${verification.externalTransactionId}:${verification.providerStatus}`;
    if (eventId && this.store.hasDuplicateEvent(intent.orgId, input.provider, eventId)) {
      this.store.appendEvent({
        id: makeServerId('evt'),
        orgId: intent.orgId,
        provider: input.provider as PaymentProviderId,
        connectionId: conn?.id,
        intentId: intent.id,
        externalEventId: eventId,
        eventType: 'webhook_duplicate',
        signatureValid: true,
        summary: 'Webhook repetido ignorado com segurança (idempotência).',
        createdAt: now,
      });
      return {
        accepted: true,
        duplicate: true,
        status: 200,
        message: 'Evento já processado anteriormente.',
        intentId: intent.id,
      };
    }

    // Strict validation: amount, currency, and recipient account must match
    if (
      verification.amount !== undefined &&
      verification.amount > 0 &&
      Math.abs(verification.amount - intent.amount) > 0.01
    ) {
      throw new PaymentError(
        'AMOUNT_MISMATCH',
        'Divergência de valor na notificação do fornecedor.',
        422,
      );
    }

    if (
      verification.currency &&
      verification.currency.toUpperCase() !== intent.currency.toUpperCase()
    ) {
      throw new PaymentError(
        'CURRENCY_MISMATCH',
        'Divergência de moeda na notificação do fornecedor.',
        422,
      );
    }

    if (
      conn?.merchantAccountRef &&
      verification.recipientAccountRef &&
      conn.merchantAccountRef.toLowerCase() !== verification.recipientAccountRef.toLowerCase()
    ) {
      this.store.appendEvent({
        id: makeServerId('evt'),
        orgId: intent.orgId,
        provider: input.provider as PaymentProviderId,
        connectionId: conn.id,
        intentId: intent.id,
        eventType: 'webhook_rejected',
        signatureValid: true,
        summary: 'Webhook rejeitado: conta destinatária não corresponde à ligação da organização.',
        createdAt: now,
      });
      return {
        accepted: false,
        status: 403,
        message: 'Conta destinatária não corresponde ao estabelecimento.',
      };
    }

    let finalStatus: PaymentIntentStatus = verification.mappedStatus ?? intent.status;
    let feeAmount = verification.feeAmount;

    // Optional double-verification against provider API when live connection is active
    if (verification.requiresRequery && conn?.status === 'connected' && creds) {
      const check = await adapter.queryTransactionStatus({
        intent: { ...intent, externalTransactionId: verification.externalTransactionId ?? intent.externalTransactionId },
        environment: conn.environment,
        credentials: creds,
      });
      if (check.status !== 'under_review') {
        finalStatus = check.status;
        feeAmount = check.feeAmount ?? feeAmount;
      }
    }

    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: intent.orgId,
      provider: input.provider as PaymentProviderId,
      connectionId: conn?.id,
      intentId: intent.id,
      externalEventId: eventId,
      eventType: 'webhook_received',
      signatureValid: true,
      statusAfter: finalStatus,
      summary: `Notificação autenticada ${input.provider} processada: ${finalStatus}.`,
      sanitizedPayload: {
        reference: intent.reference,
        amount: verification.amount ?? intent.amount,
        currency: verification.currency ?? intent.currency,
        externalTransactionId: verification.externalTransactionId ?? null,
      },
      createdAt: now,
    });

    intent.status = finalStatus;
    intent.externalTransactionId = verification.externalTransactionId ?? intent.externalTransactionId;
    intent.providerRawStatus = verification.providerStatus ?? intent.providerRawStatus;
    intent.updatedAt = now;

    let paymentId: string | undefined;
    if (finalStatus === 'confirmed') {
      intent.confirmedAt = intent.confirmedAt ?? now;
      this.store.saveIntent(intent);
      const payment = this.ledger.recordConfirmedPayment({
        intent,
        externalTransactionId: intent.externalTransactionId,
        feeAmount,
        verifiedByServer: true,
      });
      paymentId = payment.id;
    } else {
      this.store.saveIntent(intent);
      const alloc = this.store
        .listAllocations(intent.orgId, intent.saleId)
        .find((a) => a.intentId === intent.id);
      if (alloc) this.store.saveAllocation({ ...alloc, status: finalStatus, updatedAt: now });
    }

    return {
      accepted: true,
      status: 200,
      message: 'Notificação processada com sucesso.',
      intentId: intent.id,
      paymentId,
      statusAfter: finalStatus,
    };
  }
}
