import type {
  OrgAuthContext,
  PaymentIntent,
  PaymentMethodType,
  PaymentProviderId,
  PaymentRefund,
  SalePaymentAllocation,
} from './types';
import { PaymentError } from './types';
import { PaymentStore, makeServerId } from './store';
import { PaymentSecretVault } from './vault';
import { ProviderRegistry } from './adapters/registry';
import { PaymentLedgerService } from './paymentLedgerService';

export interface CreateAllocationPaymentInput {
  saleId: string;
  saleReceiptNumber?: string;
  branchId?: string;
  currency: string;
  isOffline?: boolean;
  allocations: Array<{
    method: PaymentMethodType;
    provider?: PaymentProviderId;
    amount: number;
    customerPhone?: string;
    idempotencyKey?: string;
    manualConfirmationAllowed?: boolean;
  }>;
  callbackBaseUrl: string;
}

export interface CreateAllocationResult {
  saleId: string;
  intents: PaymentIntent[];
  allocations: SalePaymentAllocation[];
  totalAllocated: number;
}

/**
 * PaymentService:
 * - Creates unique references & idempotent payment intents
 * - Supports single, split/mixed (e.g. 500 MT cash + 1000 MT M-Pesa), and partial payments
 * - NEVER marks initial API charge initiation as 'confirmed'
 * - Handles offline mode honestly (never fakes API confirmations)
 * - Handles timeouts safely by leaving intent 'under_review' for re-query
 */
export class PaymentService {
  constructor(
    private readonly store: PaymentStore,
    private readonly vault: PaymentSecretVault,
    private readonly registry: ProviderRegistry,
    private readonly ledger: PaymentLedgerService,
  ) {}

  private methodToDefaultProvider(method: PaymentMethodType): PaymentProviderId | undefined {
    if (method === 'mpesa') return 'mpesa';
    if (method === 'emola') return 'emola';
    if (method === 'mkesh') return 'mkesh';
    if (method === 'card' || method === 'transfer') return 'bank_gateway';
    return undefined;
  }

  public async createSalePayments(
    ctx: OrgAuthContext,
    input: CreateAllocationPaymentInput,
  ): Promise<CreateAllocationResult> {
    if (!ctx.canProcessSales) {
      throw new PaymentError('FORBIDDEN', 'Sem permissão para registar pagamentos.', 403);
    }
    if (!input.saleId || !Array.isArray(input.allocations) || input.allocations.length === 0) {
      throw new PaymentError('INVALID_INPUT', 'Informe a venda e pelo menos uma parcela de pagamento.', 400);
    }

    const intents: PaymentIntent[] = [];
    const allocations: SalePaymentAllocation[] = [];
    let totalAllocated = 0;

    for (const part of input.allocations) {
      const amount = Number(part.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new PaymentError('INVALID_AMOUNT', 'Cada parcela de pagamento deve ser superior a zero.', 400);
      }

      const idempotencyKey = (part.idempotencyKey || makeServerId('idem')).slice(0, 100);
      const existing = this.store.findIntentByIdempotencyKey(ctx.orgId, idempotencyKey);
      if (existing) {
        intents.push(existing);
        const existingAlloc = this.store
          .listAllocations(ctx.orgId, existing.saleId)
          .find((a) => a.intentId === existing.id);
        if (existingAlloc) allocations.push(existingAlloc);
        totalAllocated += existing.amount;
        continue;
      }

      const now = new Date().toISOString();
      const reference = `POS${Date.now().toString(36).toUpperCase()}${makeServerId('r').slice(2, 6).toUpperCase()}`;
      const isCash = part.method === 'cash';
      const isCredit = part.method === 'credit';
      const provider = part.provider ?? this.methodToDefaultProvider(part.method);
      const connection = provider
        ? this.store.findConnectionByProvider(ctx.orgId, provider, input.branchId)
        : undefined;

      // Offline safeguard: never start API charges or pretend they succeeded offline!
      const offlineElectronic = Boolean(input.isOffline && !isCash && !isCredit);
      const intent: PaymentIntent = {
        id: makeServerId('pi'),
        orgId: ctx.orgId,
        branchId: input.branchId,
        saleId: input.saleId,
        saleReceiptNumber: input.saleReceiptNumber,
        connectionId: connection?.id,
        provider,
        method: part.method,
        amount: Number(amount.toFixed(2)),
        currency: input.currency || 'MZN',
        customerPhone: part.customerPhone?.trim() || undefined,
        reference,
        idempotencyKey,
        recipientAccountRef: connection?.merchantAccountRef,
        status: isCash ? 'created' : offlineElectronic ? 'pending' : 'created',
        isOfflineManual: Boolean(input.isOffline && isCash) || Boolean(part.manualConfirmationAllowed),
        requiresServerVerification: !isCash && !isCredit,
        pollAttempts: 0,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        createdByUid: ctx.user.uid,
        createdAt: now,
        updatedAt: now,
      };
      this.store.saveIntent(intent);

      this.store.appendEvent({
        id: makeServerId('evt'),
        orgId: ctx.orgId,
        provider: provider ?? 'manual',
        connectionId: connection?.id,
        intentId: intent.id,
        eventType: 'intent_created',
        idempotencyKey,
        statusAfter: intent.status,
        summary: `Intenção de pagamento criada (${part.method}, ${intent.amount.toFixed(2)} ${intent.currency}).`,
        sanitizedPayload: { saleId: input.saleId, reference, isOffline: Boolean(input.isOffline) },
        createdAt: now,
      });

      const alloc: SalePaymentAllocation = {
        id: makeServerId('alloc'),
        orgId: ctx.orgId,
        branchId: input.branchId,
        saleId: input.saleId,
        intentId: intent.id,
        method: part.method,
        provider: provider ?? 'manual',
        allocatedAmount: intent.amount,
        currency: intent.currency,
        status: intent.status,
        isPhysicalCash: isCash,
        createdAt: now,
        updatedAt: now,
      };
      this.store.saveAllocation(alloc);

      // Process physical cash immediately in ledger
      if (isCash) {
        intent.status = 'confirmed';
        intent.confirmedAt = now;
        intent.updatedAt = now;
        this.store.saveIntent(intent);
        this.ledger.recordConfirmedPayment({
          intent,
          verifiedByServer: true,
        });
      } else if (isCredit) {
        // Credit sale stays pending for later payment
        intent.status = 'pending';
        intent.updatedAt = now;
        this.store.saveIntent(intent);
        this.store.saveAllocation({ ...alloc, status: 'pending', updatedAt: now });
      } else if (offlineElectronic) {
        intent.failureMessage = 'Registado em modo offline — pendente de verificação online.';
        this.store.saveIntent(intent);
      } else if (provider && connection && connection.status === 'connected' && connection.secretRefId) {
        const creds = this.vault.readSecret(ctx.orgId, connection.secretRefId);
        if (creds) {
          const adapter = this.registry.get(provider);
          const charge = await adapter.initiateCharge({
            intent,
            environment: connection.environment,
            credentials: creds,
            callbackUrl: `${input.callbackBaseUrl}/api/payments/webhooks/${provider}`,
          });

          intent.status = charge.status; // strictly pending | declined | under_review
          intent.externalTransactionId = charge.externalTransactionId;
          intent.providerRawStatus = charge.providerRawStatus;
          intent.failureCode = charge.failureCode;
          intent.failureMessage = charge.failureMessage;
          intent.updatedAt = new Date().toISOString();
          this.store.saveIntent(intent);
          this.store.saveAllocation({ ...alloc, status: intent.status, updatedAt: intent.updatedAt });

          this.store.appendEvent({
            id: makeServerId('evt'),
            orgId: ctx.orgId,
            provider,
            connectionId: connection.id,
            intentId: intent.id,
            eventType: charge.status === 'under_review' ? 'charge_timeout' : 'charge_requested',
            statusAfter: charge.status,
            summary: `Cobrança ${provider} iniciada: ${charge.status}.`,
            sanitizedPayload: {
              reference: intent.reference,
              providerRawStatus: charge.providerRawStatus ?? null,
            },
            createdAt: intent.updatedAt,
          });
        }
      } else {
        // Electronic method without active verified connection -> pending manual verification
        intent.status = 'pending';
        intent.failureMessage =
          'Fornecedor sem conexão verificada. Aguarda confirmação manual ou ativação da conta do comerciante.';
        intent.updatedAt = new Date().toISOString();
        this.store.saveIntent(intent);
        this.store.saveAllocation({ ...alloc, status: 'pending', updatedAt: intent.updatedAt });
      }

      intents.push(intent);
      allocations.push(
        this.store.listAllocations(ctx.orgId, input.saleId).find((a) => a.intentId === intent.id) ?? alloc,
      );
      totalAllocated += intent.amount;
    }

    return {
      saleId: input.saleId,
      intents,
      allocations,
      totalAllocated: Number(totalAllocated.toFixed(2)),
    };
  }

  public async queryIntentStatus(ctx: OrgAuthContext, intentId: string): Promise<PaymentIntent> {
    const intent = this.store.getIntent(ctx.orgId, intentId);
    if (!intent) {
      throw new PaymentError('INTENT_NOT_FOUND', 'Intenção de pagamento não encontrada.', 404);
    }
    if (!intent.provider || !intent.connectionId) {
      return intent;
    }
    const conn = this.store.getConnection(ctx.orgId, intent.connectionId);
    if (!conn || !conn.secretRefId) return intent;
    const creds = this.vault.readSecret(ctx.orgId, conn.secretRefId);
    if (!creds) return intent;

    const adapter = this.registry.get(intent.provider);
    const result = await adapter.queryTransactionStatus({
      intent,
      environment: conn.environment,
      credentials: creds,
    });
    const now = new Date().toISOString();
    intent.pollAttempts += 1;
    intent.lastPolledAt = now;
    intent.status = result.status;
    intent.providerRawStatus = result.providerRawStatus ?? intent.providerRawStatus;
    intent.externalTransactionId = result.externalTransactionId ?? intent.externalTransactionId;
    intent.updatedAt = now;

    if (result.status === 'confirmed') {
      intent.confirmedAt = intent.confirmedAt ?? now;
      this.store.saveIntent(intent);
      this.ledger.recordConfirmedPayment({
        intent,
        externalTransactionId: result.externalTransactionId,
        feeAmount: result.feeAmount,
        verifiedByServer: true,
      });
    } else {
      this.store.saveIntent(intent);
      const alloc = this.store
        .listAllocations(ctx.orgId, intent.saleId)
        .find((a) => a.intentId === intent.id);
      if (alloc) this.store.saveAllocation({ ...alloc, status: result.status, updatedAt: now });
    }

    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: ctx.orgId,
      provider: intent.provider,
      connectionId: conn.id,
      intentId: intent.id,
      eventType: 'status_queried',
      statusAfter: result.status,
      summary: `Consulta de estado ${intent.provider}: ${result.status}.`,
      createdAt: now,
    });

    return intent;
  }

  public async requestRefund(
    ctx: OrgAuthContext,
    params: { paymentId: string; amount: number; reason: string },
  ): Promise<PaymentRefund> {
    if (!ctx.canRefund) {
      throw new PaymentError('FORBIDDEN', 'Sem permissão para emitir reembolsos.', 403);
    }
    const payment = this.store.getPayment(ctx.orgId, params.paymentId);
    if (!payment) {
      throw new PaymentError('PAYMENT_NOT_FOUND', 'Pagamento não encontrado.', 404);
    }
    const remaining = Number((payment.amount - payment.refundedAmount).toFixed(2));
    if (params.amount <= 0 || params.amount > remaining) {
      throw new PaymentError(
        'INVALID_REFUND_AMOUNT',
        `Valor de reembolso inválido. Saldo reembolsável: ${remaining.toFixed(2)} ${payment.currency}.`,
        400,
      );
    }

    const now = new Date().toISOString();
    let status: PaymentRefund['status'] = 'under_review';
    let externalRefundId: string | undefined;

    if (payment.isPhysicalCash) {
      status = 'confirmed';
    } else if (payment.provider !== 'manual' && payment.connectionId) {
      const conn = this.store.getConnection(ctx.orgId, payment.connectionId);
      const intent = this.store.getIntent(ctx.orgId, payment.intentId);
      const creds = conn?.secretRefId ? this.vault.readSecret(ctx.orgId, conn.secretRefId) : null;
      if (conn && intent && creds) {
        const adapter = this.registry.get(payment.provider);
        const res = await adapter.requestRefund({
          intent,
          amount: params.amount,
          reason: params.reason,
          environment: conn.environment,
          credentials: creds,
        });
        status = res.status;
        externalRefundId = res.externalRefundId;
      }
    }

    const refund: PaymentRefund = {
      id: makeServerId('ref'),
      orgId: ctx.orgId,
      paymentId: payment.id,
      intentId: payment.intentId,
      saleId: payment.saleId,
      provider: payment.provider,
      amount: Number(params.amount.toFixed(2)),
      currency: payment.currency,
      reason: params.reason.slice(0, 200),
      externalRefundId,
      status,
      createdByUid: ctx.user.uid,
      createdAt: now,
      updatedAt: now,
    };
    this.store.saveRefund(refund);

    if (status === 'confirmed') {
      this.ledger.recordRefundImpact(ctx.orgId, payment.id, refund.amount);
    }

    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: ctx.orgId,
      provider: payment.provider,
      connectionId: payment.connectionId,
      intentId: payment.intentId,
      paymentId: payment.id,
      eventType: 'refund_processed',
      statusAfter: status,
      summary: `Reembolso de ${refund.amount.toFixed(2)} ${refund.currency}: ${status}.`,
      sanitizedPayload: { reason: refund.reason, refundId: refund.id },
      createdAt: now,
    });

    return refund;
  }

  public confirmManualVerification(
    ctx: OrgAuthContext,
    intentId: string,
    referenceNote: string,
  ): PaymentIntent {
    if (!ctx.canManagePayments) {
      throw new PaymentError(
        'FORBIDDEN',
        'Apenas gestor ou proprietário pode confirmar manualmente pagamentos eletrónicos.',
        403,
      );
    }
    const intent = this.store.getIntent(ctx.orgId, intentId);
    if (!intent) {
      throw new PaymentError('INTENT_NOT_FOUND', 'Intenção de pagamento não encontrada.', 404);
    }
    const now = new Date().toISOString();
    intent.status = 'confirmed';
    intent.externalTransactionId = referenceNote.trim() || intent.externalTransactionId;
    intent.requiresServerVerification = false;
    intent.isOfflineManual = true;
    intent.confirmedAt = now;
    intent.updatedAt = now;
    this.store.saveIntent(intent);
    this.ledger.recordConfirmedPayment({
      intent,
      externalTransactionId: intent.externalTransactionId,
      verifiedByServer: false,
    });
    return intent;
  }
}
