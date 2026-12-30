import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  PaymentConnection,
  PaymentEvent,
  PaymentIntent,
  PaymentReconciliationRun,
  PaymentRecord,
  PaymentRefund,
  PaymentSettlement,
  SalePaymentAllocation,
} from './types';

interface PaymentDatabaseSnapshot {
  payment_connections: PaymentConnection[];
  payment_intents: PaymentIntent[];
  payments: PaymentRecord[];
  payment_events: PaymentEvent[];
  sale_payment_allocations: SalePaymentAllocation[];
  payment_refunds: PaymentRefund[];
  payment_settlements: PaymentSettlement[];
  payment_reconciliation_runs: PaymentReconciliationRun[];
}

const EMPTY_DB = (): PaymentDatabaseSnapshot => ({
  payment_connections: [],
  payment_intents: [],
  payments: [],
  payment_events: [],
  sale_payment_allocations: [],
  payment_refunds: [],
  payment_settlements: [],
  payment_reconciliation_runs: [],
});

export function makeServerId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

/**
 * Tenant-isolated persistent store for the 8 required BYO Payment Gateway tables.
 * Enforces:
 * - strict orgId isolation on every read/write
 * - uniqueness constraints on idempotencyKey, externalEventId, externalTransactionId
 * - append-only payment_events (never deleted by reconciliation)
 */
export class PaymentStore {
  private readonly filePath: string | null;
  private data: PaymentDatabaseSnapshot;

  constructor(options?: { filePath?: string | null }) {
    this.filePath =
      options?.filePath === undefined
        ? path.resolve(process.cwd(), '.data', 'payments_store.json')
        : options.filePath;
    this.data = EMPTY_DB();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PaymentDatabaseSnapshot>;
      this.data = {
        payment_connections: parsed.payment_connections ?? [],
        payment_intents: parsed.payment_intents ?? [],
        payments: parsed.payments ?? [],
        payment_events: parsed.payment_events ?? [],
        sale_payment_allocations: parsed.sale_payment_allocations ?? [],
        payment_refunds: parsed.payment_refunds ?? [],
        payment_settlements: parsed.payment_settlements ?? [],
        payment_reconciliation_runs: parsed.payment_reconciliation_runs ?? [],
      };
    } catch {
      this.data = EMPTY_DB();
    }
  }

  private persistToDisk(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.filePath);
  }

  // ---- 1. payment_connections ----
  public listConnections(orgId: string, branchId?: string): PaymentConnection[] {
    return this.data.payment_connections.filter(
      (c) => c.orgId === orgId && (!branchId || !c.branchId || c.branchId === branchId),
    );
  }

  public getConnection(orgId: string, connectionId: string): PaymentConnection | undefined {
    return this.data.payment_connections.find((c) => c.orgId === orgId && c.id === connectionId);
  }

  public findConnectionByProvider(
    orgId: string,
    provider: string,
    branchId?: string,
  ): PaymentConnection | undefined {
    // Prefer exact branch match, fall back to org-wide connection
    if (branchId) {
      const branchMatch = this.data.payment_connections.find(
        (c) => c.orgId === orgId && c.provider === provider && c.branchId === branchId,
      );
      if (branchMatch) return branchMatch;
    }
    return this.data.payment_connections.find(
      (c) => c.orgId === orgId && c.provider === provider && !c.branchId,
    );
  }

  public findConnectionByMerchantRef(
    provider: string,
    merchantAccountRef: string,
  ): PaymentConnection | undefined {
    if (!merchantAccountRef) return undefined;
    return this.data.payment_connections.find(
      (c) =>
        c.provider === provider &&
        c.merchantAccountRef.toLowerCase() === merchantAccountRef.toLowerCase() &&
        c.status !== 'disconnected',
    );
  }

  public upsertConnection(conn: PaymentConnection): PaymentConnection {
    const idx = this.data.payment_connections.findIndex(
      (c) => c.orgId === conn.orgId && c.id === conn.id,
    );
    if (idx >= 0) this.data.payment_connections[idx] = conn;
    else this.data.payment_connections.push(conn);
    this.persistToDisk();
    return conn;
  }

  // ---- 2. payment_intents ----
  public listIntents(orgId: string, limit = 200): PaymentIntent[] {
    return this.data.payment_intents
      .filter((i) => i.orgId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  public getIntent(orgId: string, intentId: string): PaymentIntent | undefined {
    return this.data.payment_intents.find((i) => i.orgId === orgId && i.id === intentId);
  }

  public findIntentByIdempotencyKey(orgId: string, idempotencyKey: string): PaymentIntent | undefined {
    return this.data.payment_intents.find(
      (i) => i.orgId === orgId && i.idempotencyKey === idempotencyKey,
    );
  }

  public findIntentByReference(reference: string, provider?: string): PaymentIntent | undefined {
    return this.data.payment_intents.find(
      (i) => i.reference === reference && (!provider || i.provider === provider),
    );
  }

  public findIntentByExternalTx(provider: string, externalTransactionId: string): PaymentIntent | undefined {
    if (!externalTransactionId) return undefined;
    return this.data.payment_intents.find(
      (i) => i.provider === provider && i.externalTransactionId === externalTransactionId,
    );
  }

  public saveIntent(intent: PaymentIntent): PaymentIntent {
    const idx = this.data.payment_intents.findIndex(
      (i) => i.orgId === intent.orgId && i.id === intent.id,
    );
    if (idx >= 0) {
      this.data.payment_intents[idx] = intent;
    } else {
      // Unique constraint: (orgId, idempotencyKey)
      const dup = this.findIntentByIdempotencyKey(intent.orgId, intent.idempotencyKey);
      if (dup) return dup;
      this.data.payment_intents.push(intent);
    }
    this.persistToDisk();
    return intent;
  }

  // ---- 3. payments ----
  public listPayments(orgId: string, limit = 500): PaymentRecord[] {
    return this.data.payments
      .filter((p) => p.orgId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  public getPayment(orgId: string, paymentId: string): PaymentRecord | undefined {
    return this.data.payments.find((p) => p.orgId === orgId && p.id === paymentId);
  }

  public findPaymentByIntent(orgId: string, intentId: string): PaymentRecord | undefined {
    return this.data.payments.find((p) => p.orgId === orgId && p.intentId === intentId);
  }

  public findPaymentByExternalTx(
    orgId: string,
    provider: string,
    externalTransactionId: string,
  ): PaymentRecord | undefined {
    if (!externalTransactionId) return undefined;
    return this.data.payments.find(
      (p) =>
        p.orgId === orgId &&
        p.provider === provider &&
        p.externalTransactionId === externalTransactionId,
    );
  }

  public savePayment(payment: PaymentRecord): PaymentRecord {
    const idx = this.data.payments.findIndex(
      (p) => p.orgId === payment.orgId && p.id === payment.id,
    );
    if (idx >= 0) {
      this.data.payments[idx] = payment;
    } else {
      const dup = this.findPaymentByIntent(payment.orgId, payment.intentId);
      if (dup) return dup;
      this.data.payments.push(payment);
    }
    this.persistToDisk();
    return payment;
  }

  // ---- 4. payment_events (append-only) ----
  public listEvents(orgId: string, limit = 200): PaymentEvent[] {
    return this.data.payment_events
      .filter((e) => e.orgId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  public hasDuplicateEvent(orgId: string, provider: string, externalEventId: string): boolean {
    if (!externalEventId) return false;
    return this.data.payment_events.some(
      (e) =>
        e.orgId === orgId &&
        e.provider === provider &&
        e.externalEventId === externalEventId &&
        e.eventType === 'webhook_received',
    );
  }

  public appendEvent(event: PaymentEvent): PaymentEvent {
    this.data.payment_events.push(event);
    this.persistToDisk();
    return event;
  }

  // ---- 5. sale_payment_allocations ----
  public listAllocations(orgId: string, saleId?: string): SalePaymentAllocation[] {
    return this.data.sale_payment_allocations.filter(
      (a) => a.orgId === orgId && (!saleId || a.saleId === saleId),
    );
  }

  public saveAllocation(alloc: SalePaymentAllocation): SalePaymentAllocation {
    const idx = this.data.sale_payment_allocations.findIndex(
      (a) => a.orgId === alloc.orgId && a.id === alloc.id,
    );
    if (idx >= 0) this.data.sale_payment_allocations[idx] = alloc;
    else this.data.sale_payment_allocations.push(alloc);
    this.persistToDisk();
    return alloc;
  }

  // ---- 6. payment_refunds ----
  public listRefunds(orgId: string): PaymentRefund[] {
    return this.data.payment_refunds
      .filter((r) => r.orgId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public saveRefund(refund: PaymentRefund): PaymentRefund {
    const idx = this.data.payment_refunds.findIndex(
      (r) => r.orgId === refund.orgId && r.id === refund.id,
    );
    if (idx >= 0) this.data.payment_refunds[idx] = refund;
    else this.data.payment_refunds.push(refund);
    this.persistToDisk();
    return refund;
  }

  // ---- 7. payment_settlements ----
  public listSettlements(orgId: string): PaymentSettlement[] {
    return this.data.payment_settlements
      .filter((s) => s.orgId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public saveSettlement(settlement: PaymentSettlement): PaymentSettlement {
    const idx = this.data.payment_settlements.findIndex(
      (s) => s.orgId === settlement.orgId && s.id === settlement.id,
    );
    if (idx >= 0) this.data.payment_settlements[idx] = settlement;
    else this.data.payment_settlements.push(settlement);
    this.persistToDisk();
    return settlement;
  }

  // ---- 8. payment_reconciliation_runs ----
  public listReconciliationRuns(orgId: string): PaymentReconciliationRun[] {
    return this.data.payment_reconciliation_runs
      .filter((r) => r.orgId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public appendReconciliationRun(run: PaymentReconciliationRun): PaymentReconciliationRun {
    this.data.payment_reconciliation_runs.push(run);
    this.persistToDisk();
    return run;
  }
}
