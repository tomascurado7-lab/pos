import express, { type Request, type Response } from 'express';
import { PaymentError, type PaymentSaleSummaryInput } from './types';
import { PaymentStore } from './store';
import { PaymentSecretVault } from './vault';
import { ProviderRegistry } from './adapters/registry';
import { PaymentLedgerService } from './paymentLedgerService';
import { PaymentConnectionService } from './paymentConnectionService';
import { PaymentService } from './paymentService';
import { PaymentWebhookService } from './paymentWebhookService';
import { PaymentReconciliationService } from './paymentReconciliationService';
import { requireFirebaseAuth, requireOrgAccess } from './authMiddleware';

export interface PaymentHubDependencies {
  store: PaymentStore;
  vault: PaymentSecretVault;
  registry: ProviderRegistry;
  ledger: PaymentLedgerService;
  connections: PaymentConnectionService;
  payments: PaymentService;
  webhooks: PaymentWebhookService;
  reconciliation: PaymentReconciliationService;
}

export function createPaymentHub(overrides?: {
  vaultKey?: string;
  vaultFilePath?: string | null;
  storeFilePath?: string | null;
}): PaymentHubDependencies {
  const store = new PaymentStore({ filePath: overrides?.storeFilePath });
  const vault = new PaymentSecretVault({
    masterKey: overrides?.vaultKey,
    filePath: overrides?.vaultFilePath,
  });
  const registry = new ProviderRegistry();
  const ledger = new PaymentLedgerService(store);
  const connections = new PaymentConnectionService(store, vault, registry);
  const payments = new PaymentService(store, vault, registry, ledger);
  const webhooks = new PaymentWebhookService(store, vault, registry, ledger);
  const reconciliation = new PaymentReconciliationService(store);
  return { store, vault, registry, ledger, connections, payments, webhooks, reconciliation };
}

function sendError(res: Response, err: unknown): void {
  if (err instanceof PaymentError) {
    res.status(err.statusCode).json({ error: err.code, message: err.message });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Erro interno no hub de pagamentos.';
  res.status(500).json({ error: 'INTERNAL_ERROR', message: msg });
}

export function createPaymentsRouter(hub = createPaymentHub()): express.Router {
  const router = express.Router();

  // ---- Public provider catalog (no secrets, metadata only) ----
  router.get('/providers', (_req: Request, res: Response) => {
    res.json({ providers: hub.registry.listCatalog() });
  });

  // ---- Public Webhook receiver (HMAC / signature verified per provider) ----
  router.post('/webhooks/:provider', async (req: Request, res: Response) => {
    try {
      const provider = String(req.params.provider || '').trim().toLowerCase();
      const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
      const parsedBody =
        req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

      const result = await hub.webhooks.handleWebhook({
        provider,
        headers: req.headers,
        rawBody,
        parsedBody,
      });
      res.status(result.status).json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  // ---- Authenticated & Tenant-Isolated Routes ----
  router.use('/orgs/:orgId', requireFirebaseAuth, requireOrgAccess);

  // 1. Connections
  router.get('/orgs/:orgId/connections', (req: Request, res: Response) => {
    try {
      const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
      res.json({ connections: hub.connections.listConnections(req.orgAuth!, branchId) });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/orgs/:orgId/connections', async (req: Request, res: Response) => {
    try {
      const conn = await hub.connections.connectOrConfigure(req.orgAuth!, {
        provider: req.body?.provider,
        branchId: req.body?.branchId,
        authFlow: req.body?.authFlow || 'api_credentials',
        environment: req.body?.environment || 'sandbox',
        accountLabel: String(req.body?.accountLabel || ''),
        credentials:
          req.body?.credentials && typeof req.body.credentials === 'object'
            ? req.body.credentials
            : {},
      });
      res.status(201).json({ connection: conn });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/orgs/:orgId/connections/:connectionId/rotate', async (req: Request, res: Response) => {
    try {
      const conn = await hub.connections.rotateCredentials(
        req.orgAuth!,
        String(req.params.connectionId),
        req.body?.credentials && typeof req.body.credentials === 'object'
          ? req.body.credentials
          : {},
      );
      res.json({ connection: conn });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/orgs/:orgId/connections/:connectionId/test', async (req: Request, res: Response) => {
    try {
      const conn = await hub.connections.testConnection(
        req.orgAuth!,
        String(req.params.connectionId),
      );
      res.json({ connection: conn });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.delete('/orgs/:orgId/connections/:connectionId', (req: Request, res: Response) => {
    try {
      const conn = hub.connections.disconnect(req.orgAuth!, String(req.params.connectionId));
      res.json({ connection: conn });
    } catch (err) {
      sendError(res, err);
    }
  });

  // 2. Payment Intents & Allocations (single, mixed/split, partial)
  router.get('/orgs/:orgId/intents', (req: Request, res: Response) => {
    try {
      res.json({
        intents: hub.store.listIntents(req.orgAuth!.orgId),
        allocations: hub.store.listAllocations(req.orgAuth!.orgId),
        payments: hub.store.listPayments(req.orgAuth!.orgId),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/orgs/:orgId/intents', async (req: Request, res: Response) => {
    try {
      const baseOrigin =
        process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const result = await hub.payments.createSalePayments(req.orgAuth!, {
        saleId: String(req.body?.saleId || ''),
        saleReceiptNumber: req.body?.saleReceiptNumber,
        branchId: req.body?.branchId,
        currency: String(req.body?.currency || 'MZN'),
        isOffline: Boolean(req.body?.isOffline),
        allocations: Array.isArray(req.body?.allocations) ? req.body.allocations : [],
        callbackBaseUrl: baseOrigin.replace(/\/$/, ''),
      });
      res.status(201).json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/orgs/:orgId/intents/:intentId/query', async (req: Request, res: Response) => {
    try {
      const intent = await hub.payments.queryIntentStatus(
        req.orgAuth!,
        String(req.params.intentId),
      );
      res.json({ intent });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/orgs/:orgId/intents/:intentId/confirm-manual', (req: Request, res: Response) => {
    try {
      const intent = hub.payments.confirmManualVerification(
        req.orgAuth!,
        String(req.params.intentId),
        String(req.body?.referenceNote || ''),
      );
      res.json({ intent });
    } catch (err) {
      sendError(res, err);
    }
  });

  // 3. Refunds
  router.get('/orgs/:orgId/refunds', (req: Request, res: Response) => {
    res.json({ refunds: hub.store.listRefunds(req.orgAuth!.orgId) });
  });

  router.post('/orgs/:orgId/refunds', async (req: Request, res: Response) => {
    try {
      const refund = await hub.payments.requestRefund(req.orgAuth!, {
        paymentId: String(req.body?.paymentId || ''),
        amount: Number(req.body?.amount),
        reason: String(req.body?.reason || 'Devolução solicitada no POS'),
      });
      res.status(201).json({ refund });
    } catch (err) {
      sendError(res, err);
    }
  });

  // 4. Settlements
  router.get('/orgs/:orgId/settlements', (req: Request, res: Response) => {
    res.json({ settlements: hub.store.listSettlements(req.orgAuth!.orgId) });
  });

  router.post('/orgs/:orgId/settlements', (req: Request, res: Response) => {
    try {
      if (!req.orgAuth!.canManagePayments) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Sem permissão para registar liquidações.' });
        return;
      }
      const settlement = hub.ledger.recordSettlement({
        orgId: req.orgAuth!.orgId,
        connectionId: req.body?.connectionId,
        provider: req.body?.provider,
        batchReference: String(req.body?.batchReference || `STL-${Date.now()}`),
        paymentIds: Array.isArray(req.body?.paymentIds) ? req.body.paymentIds : [],
        feeAmount: typeof req.body?.feeAmount === 'number' ? req.body.feeAmount : undefined,
        currency: String(req.body?.currency || 'MZN'),
      });
      res.status(201).json({ settlement });
    } catch (err) {
      sendError(res, err);
    }
  });

  // 5. Events & Audit
  router.get('/orgs/:orgId/events', (req: Request, res: Response) => {
    res.json({ events: hub.store.listEvents(req.orgAuth!.orgId) });
  });

  // 6. Dashboard Metrics (persisted server ledger)
  router.get('/orgs/:orgId/dashboard', (req: Request, res: Response) => {
    const currency = typeof req.query.currency === 'string' ? req.query.currency : 'MZN';
    res.json({ metrics: hub.ledger.getDashboardMetrics(req.orgAuth!.orgId, currency) });
  });

  // 7. Reconciliation
  router.get('/orgs/:orgId/reconciliation', (req: Request, res: Response) => {
    res.json({ runs: hub.store.listReconciliationRuns(req.orgAuth!.orgId) });
  });

  router.post('/orgs/:orgId/reconciliation/run', (req: Request, res: Response) => {
    try {
      if (!req.orgAuth!.canManagePayments) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Sem permissão para executar reconciliação.' });
        return;
      }
      const sales: PaymentSaleSummaryInput[] = Array.isArray(req.body?.sales)
        ? req.body.sales
        : [];
      const run = hub.reconciliation.runReconciliation(req.orgAuth!, {
        sales,
        trigger: 'manual',
        periodStart: req.body?.periodStart,
        periodEnd: req.body?.periodEnd,
      });
      res.status(201).json({ run });
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}
