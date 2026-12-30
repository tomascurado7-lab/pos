import type {
  PaymentDashboardMetrics,
  PaymentIntent,
  PaymentRecord,
  PaymentSettlement,
} from './types';
import { PaymentStore, makeServerId } from './store';

/**
 * PaymentLedgerService:
 * - Single source of truth for confirmed payments, refunds, reversals, fees, and settlements
 * - Strictly separates physical drawer cash from M-Pesa / e-Mola / mKesh / card / transfer
 * - Strictly separates confirmed amounts from actually settled amounts
 */
export class PaymentLedgerService {
  constructor(private readonly store: PaymentStore) {}

  public recordConfirmedPayment(params: {
    intent: PaymentIntent;
    externalTransactionId?: string;
    feeAmount?: number;
    verifiedByServer: boolean;
  }): PaymentRecord {
    const existing = this.store.findPaymentByIntent(params.intent.orgId, params.intent.id);
    if (existing) {
      return existing;
    }

    const now = new Date().toISOString();
    const isPhysicalCash = params.intent.method === 'cash';
    const fee = Math.max(0, Number((params.feeAmount ?? 0).toFixed(2)));
    const amount = Number(params.intent.amount.toFixed(2));
    const netAmount = Math.max(0, Number((amount - fee).toFixed(2)));

    const record: PaymentRecord = {
      id: makeServerId('pay'),
      orgId: params.intent.orgId,
      branchId: params.intent.branchId,
      saleId: params.intent.saleId,
      intentId: params.intent.id,
      connectionId: params.intent.connectionId,
      provider: params.intent.provider ?? 'manual',
      method: params.intent.method,
      amount,
      feeAmount: fee,
      netAmount,
      refundedAmount: 0,
      currency: params.intent.currency,
      externalTransactionId: params.externalTransactionId ?? params.intent.externalTransactionId,
      reference: params.intent.reference,
      recipientAccountRef: params.intent.recipientAccountRef,
      status: 'confirmed',
      settlementStatus: isPhysicalCash ? 'not_applicable' : 'unsettled',
      isPhysicalCash,
      verifiedByServer: params.verifiedByServer,
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    this.store.savePayment(record);

    // Sync sale_payment_allocations record
    const allocs = this.store.listAllocations(params.intent.orgId, params.intent.saleId);
    const matching = allocs.find((a) => a.intentId === params.intent.id);
    if (matching) {
      this.store.saveAllocation({
        ...matching,
        paymentId: record.id,
        status: 'confirmed',
        updatedAt: now,
      });
    }

    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: params.intent.orgId,
      provider: record.provider,
      connectionId: record.connectionId,
      intentId: record.intentId,
      paymentId: record.id,
      eventType: 'payment_confirmed',
      statusAfter: 'confirmed',
      summary: `Pagamento confirmado (${record.method}, ${record.amount.toFixed(2)} ${record.currency}).`,
      sanitizedPayload: {
        reference: record.reference,
        amount: record.amount,
        feeAmount: record.feeAmount,
        isPhysicalCash: record.isPhysicalCash,
        verifiedByServer: record.verifiedByServer,
      },
      createdAt: now,
    });

    return record;
  }

  public recordRefundImpact(
    orgId: string,
    paymentId: string,
    refundAmount: number,
  ): PaymentRecord | undefined {
    const payment = this.store.getPayment(orgId, paymentId);
    if (!payment) return undefined;

    const now = new Date().toISOString();
    const nextRefunded = Math.min(
      payment.amount,
      Number((payment.refundedAmount + refundAmount).toFixed(2)),
    );
    const nextStatus = nextRefunded >= payment.amount ? 'refunded' : 'partially_refunded';

    const updated: PaymentRecord = {
      ...payment,
      refundedAmount: nextRefunded,
      status: nextStatus,
      updatedAt: now,
    };
    this.store.savePayment(updated);

    const allocs = this.store.listAllocations(orgId, payment.saleId);
    const matching = allocs.find((a) => a.intentId === payment.intentId);
    if (matching) {
      this.store.saveAllocation({ ...matching, status: nextStatus, updatedAt: now });
    }
    return updated;
  }

  public recordSettlement(params: {
    orgId: string;
    connectionId?: string;
    provider: PaymentSettlement['provider'];
    batchReference: string;
    paymentIds: string[];
    feeAmount?: number;
    currency: string;
  }): PaymentSettlement {
    const now = new Date().toISOString();
    const matched = params.paymentIds
      .map((id) => this.store.getPayment(params.orgId, id))
      .filter((p): p is PaymentRecord => Boolean(p && p.orgId === params.orgId && !p.isPhysicalCash));

    const grossAmount = Number(matched.reduce((sum, p) => sum + (p.amount - p.refundedAmount), 0).toFixed(2));
    const feeAmount = Math.max(0, Number((params.feeAmount ?? matched.reduce((s, p) => s + p.feeAmount, 0)).toFixed(2)));
    const netAmount = Math.max(0, Number((grossAmount - feeAmount).toFixed(2)));

    const settlement: PaymentSettlement = {
      id: makeServerId('stl'),
      orgId: params.orgId,
      connectionId: params.connectionId,
      provider: params.provider,
      batchReference: params.batchReference,
      grossAmount,
      feeAmount,
      netAmount,
      currency: params.currency,
      paymentIds: matched.map((p) => p.id),
      status: 'settled',
      settledAt: now,
      createdAt: now,
    };
    this.store.saveSettlement(settlement);

    for (const p of matched) {
      this.store.savePayment({
        ...p,
        settlementStatus: 'settled',
        settledAt: now,
        updatedAt: now,
      });
    }

    return settlement;
  }

  public getDashboardMetrics(orgId: string, currency = 'MZN'): PaymentDashboardMetrics {
    const intents = this.store.listIntents(orgId, 1000);
    const payments = this.store.listPayments(orgId, 1000);
    const refunds = this.store.listRefunds(orgId).filter((r) => r.status === 'confirmed');
    const settlements = this.store.listSettlements(orgId).filter((s) => s.status === 'settled');

    const totalConfirmedReceived = payments
      .filter((p) => p.status === 'confirmed' || p.status === 'partially_refunded' || p.status === 'refunded')
      .reduce((s, p) => s + p.amount, 0);

    const totalPhysicalCashConfirmed = payments
      .filter((p) => p.isPhysicalCash && p.status !== 'reversed')
      .reduce((s, p) => s + p.amount - p.refundedAmount, 0);

    const totalDigitalAndBankConfirmed = payments
      .filter((p) => !p.isPhysicalCash && p.status !== 'reversed')
      .reduce((s, p) => s + p.amount - p.refundedAmount, 0);

    const pendingIntents = intents.filter(
      (i) => i.status === 'created' || i.status === 'pending' || i.status === 'under_review',
    );
    const totalPendingAmount = pendingIntents.reduce((s, i) => s + i.amount, 0);

    const totalSettledAmount = settlements.reduce((s, st) => s + st.netAmount, 0);
    const totalUnsettledConfirmedAmount = payments
      .filter((p) => !p.isPhysicalCash && p.settlementStatus === 'unsettled' && p.status !== 'reversed')
      .reduce((s, p) => s + (p.amount - p.refundedAmount - p.feeAmount), 0);

    const totalRefundedAmount = refunds.reduce((s, r) => s + r.amount, 0);
    const totalFeesAmount = payments.reduce((s, p) => s + p.feeAmount, 0);

    const byProviderMap = new Map<
      string,
      { confirmedAmount: number; settledAmount: number; pendingAmount: number; feeAmount: number; refundedAmount: number; count: number }
    >();
    for (const p of payments) {
      const entry = byProviderMap.get(p.provider) ?? {
        confirmedAmount: 0,
        settledAmount: 0,
        pendingAmount: 0,
        feeAmount: 0,
        refundedAmount: 0,
        count: 0,
      };
      entry.confirmedAmount += p.amount;
      entry.feeAmount += p.feeAmount;
      entry.refundedAmount += p.refundedAmount;
      if (p.settlementStatus === 'settled') entry.settledAmount += p.netAmount - p.refundedAmount;
      entry.count += 1;
      byProviderMap.set(p.provider, entry);
    }
    for (const i of pendingIntents) {
      const key = i.provider ?? 'manual';
      const entry = byProviderMap.get(key) ?? {
        confirmedAmount: 0,
        settledAmount: 0,
        pendingAmount: 0,
        feeAmount: 0,
        refundedAmount: 0,
        count: 0,
      };
      entry.pendingAmount += i.amount;
      byProviderMap.set(key, entry);
    }

    const byMethodMap = new Map<
      string,
      { confirmedAmount: number; pendingAmount: number; isPhysicalCash: boolean; count: number }
    >();
    for (const p of payments) {
      const entry = byMethodMap.get(p.method) ?? {
        confirmedAmount: 0,
        pendingAmount: 0,
        isPhysicalCash: p.isPhysicalCash,
        count: 0,
      };
      entry.confirmedAmount += p.amount - p.refundedAmount;
      entry.count += 1;
      byMethodMap.set(p.method, entry);
    }
    for (const i of pendingIntents) {
      const entry = byMethodMap.get(i.method) ?? {
        confirmedAmount: 0,
        pendingAmount: 0,
        isPhysicalCash: i.method === 'cash',
        count: 0,
      };
      entry.pendingAmount += i.amount;
      byMethodMap.set(i.method, entry);
    }

    const round = (n: number) => Number(n.toFixed(2));
    return {
      orgId,
      currency,
      totalSalesFromAllocations: round(
        this.store.listAllocations(orgId).reduce((s, a) => s + a.allocatedAmount, 0),
      ),
      totalConfirmedReceived: round(totalConfirmedReceived),
      totalPhysicalCashConfirmed: round(totalPhysicalCashConfirmed),
      totalDigitalAndBankConfirmed: round(totalDigitalAndBankConfirmed),
      totalPendingAmount: round(totalPendingAmount),
      totalSettledAmount: round(totalSettledAmount),
      totalUnsettledConfirmedAmount: round(Math.max(0, totalUnsettledConfirmedAmount)),
      totalRefundedAmount: round(totalRefundedAmount),
      totalFeesAmount: round(totalFeesAmount),
      transactionCount: intents.length,
      confirmedCount: payments.length,
      pendingCount: pendingIntents.length,
      byProvider: Array.from(byProviderMap.entries()).map(([provider, v]) => ({
        provider,
        confirmedAmount: round(v.confirmedAmount),
        settledAmount: round(v.settledAmount),
        pendingAmount: round(v.pendingAmount),
        feeAmount: round(v.feeAmount),
        refundedAmount: round(v.refundedAmount),
        count: v.count,
      })),
      byMethod: Array.from(byMethodMap.entries()).map(([method, v]) => ({
        method,
        confirmedAmount: round(v.confirmedAmount),
        pendingAmount: round(v.pendingAmount),
        isPhysicalCash: v.isPhysicalCash,
        count: v.count,
      })),
      updatedAt: new Date().toISOString(),
    };
  }
}
