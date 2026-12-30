import type {
  OrgAuthContext,
  PaymentReconciliationRun,
  PaymentSaleSummaryInput,
  ReconciliationDivergence,
} from './types';
import { PaymentStore, makeServerId } from './store';

/**
 * PaymentReconciliationService:
 * - Compares POS sales, recorded payments, provider intents, settlements, refunds, and fees
 * - Flags divergences clearly without EVER deleting prior records
 * - Supports manual and automated runs
 */
export class PaymentReconciliationService {
  constructor(private readonly store: PaymentStore) {}

  public runReconciliation(
    ctx: OrgAuthContext,
    params: {
      sales: PaymentSaleSummaryInput[];
      trigger?: 'manual' | 'automatic';
      periodStart?: string;
      periodEnd?: string;
    },
  ): PaymentReconciliationRun {
    const now = new Date().toISOString();
    const intents = this.store.listIntents(ctx.orgId, 2000);
    const payments = this.store.listPayments(ctx.orgId, 2000);
    const settlements = this.store.listSettlements(ctx.orgId);
    const refunds = this.store.listRefunds(ctx.orgId);
    const allocations = this.store.listAllocations(ctx.orgId);

    const divergences: ReconciliationDivergence[] = [];
    const currency = params.sales[0]?.currency ?? payments[0]?.currency ?? 'MZN';

    // 1. Compare POS sales against allocations/payments
    for (const sale of params.sales) {
      const saleAllocs = allocations.filter((a) => a.saleId === sale.saleId);
      const confirmedSum = payments
        .filter((p) => p.saleId === sale.saleId && p.status !== 'reversed')
        .reduce((s, p) => s + p.amount, 0);

      if (saleAllocs.length === 0 && sale.total > 0) {
        divergences.push({
          id: makeServerId('div'),
          kind: 'missing_payment',
          severity: 'warning',
          saleId: sale.saleId,
          expectedAmount: sale.total,
          actualAmount: 0,
          currency: sale.currency || currency,
          message: `Venda ${sale.receiptNumber || sale.saleId} sem alocação no livro de pagamentos.`,
        });
      } else if (Math.abs(confirmedSum - sale.total) > 0.01) {
        divergences.push({
          id: makeServerId('div'),
          kind: 'amount_mismatch',
          severity: confirmedSum < sale.total ? 'warning' : 'critical',
          saleId: sale.saleId,
          expectedAmount: sale.total,
          actualAmount: Number(confirmedSum.toFixed(2)),
          currency: sale.currency || currency,
          message: `Venda ${sale.receiptNumber || sale.saleId}: total POS (${sale.total.toFixed(2)}) difere dos pagamentos confirmados (${confirmedSum.toFixed(2)}).`,
        });
      }
    }

    // 2. Flag offline or unverified pending electronic intents
    for (const intent of intents) {
      if (intent.requiresServerVerification && (intent.status === 'pending' || intent.status === 'under_review')) {
        divergences.push({
          id: makeServerId('div'),
          kind: intent.isOfflineManual ? 'offline_pending_verification' : 'provider_status_mismatch',
          severity: 'warning',
          saleId: intent.saleId,
          intentId: intent.id,
          expectedAmount: intent.amount,
          actualAmount: 0,
          currency: intent.currency,
          message: `Pagamento ${intent.reference} (${intent.method}) aguarda confirmação do fornecedor (${intent.status}).`,
        });
      }
    }

    // 3. Flag confirmed digital/bank payments not yet settled
    for (const p of payments) {
      if (!p.isPhysicalCash && p.settlementStatus === 'unsettled' && p.status !== 'reversed') {
        divergences.push({
          id: makeServerId('div'),
          kind: 'unsettled_confirmed',
          severity: 'info',
          saleId: p.saleId,
          paymentId: p.id,
          expectedAmount: p.netAmount - p.refundedAmount,
          actualAmount: 0,
          currency: p.currency,
          message: `Pagamento ${p.reference} (${p.provider}) confirmado, mas ainda não liquidado pelo fornecedor.`,
        });
      }
    }

    // 4. Flag refund mismatches (confirmed refund not reflected in payment.refundedAmount)
    for (const r of refunds) {
      if (r.status === 'confirmed') {
        const pay = payments.find((p) => p.id === r.paymentId);
        if (pay && pay.refundedAmount + 0.01 < r.amount) {
          divergences.push({
            id: makeServerId('div'),
            kind: 'refund_mismatch',
            severity: 'critical',
            saleId: r.saleId,
            paymentId: r.paymentId,
            expectedAmount: r.amount,
            actualAmount: pay.refundedAmount,
            currency: r.currency,
            message: `Reembolso ${r.id} confirmado mas não refletido integralmente no registo de pagamento.`,
          });
        }
      }
    }

    const round = (n: number) => Number(n.toFixed(2));
    const run: PaymentReconciliationRun = {
      id: makeServerId('rec'),
      orgId: ctx.orgId,
      trigger: params.trigger ?? 'manual',
      periodStart: params.periodStart ?? new Date(Date.now() - 30 * 86400_000).toISOString(),
      periodEnd: params.periodEnd ?? now,
      totalSalesPos: round(params.sales.reduce((s, x) => s + x.total, 0)),
      totalPaymentsRecorded: round(payments.reduce((s, p) => s + p.amount, 0)),
      totalProviderTransactions: intents.filter((i) => i.provider && i.provider !== undefined).length,
      totalSettled: round(settlements.reduce((s, st) => s + st.netAmount, 0)),
      totalRefunds: round(
        refunds.filter((r) => r.status === 'confirmed').reduce((s, r) => s + r.amount, 0),
      ),
      totalFees: round(payments.reduce((s, p) => s + p.feeAmount, 0)),
      divergenceCount: divergences.length,
      divergences,
      status: divergences.length > 0 ? 'divergences_found' : 'ok',
      createdByUid: ctx.user.uid,
      createdAt: now,
    };

    // Append-only run record — never deletes prior runs or transactions
    this.store.appendReconciliationRun(run);
    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: ctx.orgId,
      provider: 'manual',
      eventType: 'reconciliation_completed',
      statusAfter: run.status,
      summary: `Reconciliação concluída (${run.divergenceCount} divergência(s) encontrada(s)).`,
      sanitizedPayload: {
        runId: run.id,
        totalSalesPos: run.totalSalesPos,
        totalPaymentsRecorded: run.totalPaymentsRecorded,
        totalSettled: run.totalSettled,
      },
      createdAt: now,
    });

    return run;
  }
}
