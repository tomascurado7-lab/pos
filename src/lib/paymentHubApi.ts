import { auth } from './firebase';

export type HubProviderId =
  | 'mpesa'
  | 'emola'
  | 'mkesh'
  | 'bank_gateway'
  | 'custom_approved';

export type HubMethodType =
  | 'cash'
  | 'mpesa'
  | 'emola'
  | 'mkesh'
  | 'card'
  | 'transfer'
  | 'credit';

export type HubEnvironment = 'sandbox' | 'production';
export type HubAuthFlow = 'oauth' | 'api_credentials';

export type HubConnectionStatus =
  | 'disconnected'
  | 'pending_verification'
  | 'connected'
  | 'invalid_credentials'
  | 'error'
  | 'disabled';

export type HubIntentStatus =
  | 'created'
  | 'pending'
  | 'confirmed'
  | 'declined'
  | 'expired'
  | 'cancelled'
  | 'refunded'
  | 'partially_refunded'
  | 'reversed'
  | 'under_review';

export interface HubProviderField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'textarea';
  required: boolean;
  placeholder: string;
  helpText: string;
}

export interface HubProviderCatalog {
  id: HubProviderId;
  name: string;
  shortName: string;
  category: 'mobile_money' | 'bank_gateway' | 'approved_partner';
  description: string;
  authFlows: HubAuthFlow[];
  supportsWebhooks: boolean;
  supportsPolling: boolean;
  supportsRefunds: boolean;
  supportsPartialRefunds: boolean;
  supportedCurrencies: string[];
  approvedEnvironments: Record<HubEnvironment, string>;
  fields: HubProviderField[];
  documentationNote: string;
  securityNote: string;
  logoKey: HubProviderId;
}

export interface HubConnection {
  id: string;
  orgId: string;
  branchId?: string;
  provider: HubProviderId;
  authFlow: HubAuthFlow;
  environment: HubEnvironment;
  status: HubConnectionStatus;
  accountLabel: string;
  merchantAccountRef: string;
  webhookSecretConfigured: boolean;
  secretMeta: {
    hasCredentials: boolean;
    configuredFields: string[];
    maskedPreviews: Record<string, string>;
    keyVersion: number;
    rotatedAt?: string;
    revokedAt?: string;
  };
  lastTestedAt?: string;
  lastTestStatus?: string;
  lastTestMessage?: string;
  updatedAt: string;
}

export interface HubIntent {
  id: string;
  saleId: string;
  saleReceiptNumber?: string;
  provider?: HubProviderId;
  method: HubMethodType;
  amount: number;
  currency: string;
  reference: string;
  externalTransactionId?: string;
  status: HubIntentStatus;
  isOfflineManual: boolean;
  requiresServerVerification: boolean;
  failureMessage?: string;
  pollAttempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface HubPayment {
  id: string;
  saleId: string;
  intentId: string;
  provider: HubProviderId | 'manual';
  method: HubMethodType;
  amount: number;
  feeAmount: number;
  netAmount: number;
  refundedAmount: number;
  currency: string;
  reference: string;
  externalTransactionId?: string;
  status: HubIntentStatus;
  settlementStatus: 'unsettled' | 'settled' | 'not_applicable';
  isPhysicalCash: boolean;
  verifiedByServer: boolean;
  confirmedAt: string;
}

export interface HubEvent {
  id: string;
  provider: string;
  eventType: string;
  signatureValid?: boolean;
  statusAfter?: string;
  summary: string;
  createdAt: string;
}

export interface HubRefund {
  id: string;
  paymentId: string;
  amount: number;
  currency: string;
  reason: string;
  status: string;
  createdAt: string;
}

export interface HubSettlement {
  id: string;
  provider: string;
  batchReference: string;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  currency: string;
  paymentIds: string[];
  status: string;
  settledAt?: string;
}

export interface HubReconciliationRun {
  id: string;
  trigger: 'manual' | 'automatic';
  totalSalesPos: number;
  totalPaymentsRecorded: number;
  totalProviderTransactions: number;
  totalSettled: number;
  totalRefunds: number;
  totalFees: number;
  divergenceCount: number;
  divergences: Array<{
    id: string;
    kind: string;
    severity: 'info' | 'warning' | 'critical';
    expectedAmount?: number;
    actualAmount?: number;
    currency: string;
    message: string;
  }>;
  status: 'ok' | 'divergences_found' | 'error';
  createdAt: string;
}

export interface HubDashboardMetrics {
  orgId: string;
  currency: string;
  totalSalesFromAllocations: number;
  totalConfirmedReceived: number;
  totalPhysicalCashConfirmed: number;
  totalDigitalAndBankConfirmed: number;
  totalPendingAmount: number;
  totalSettledAmount: number;
  totalUnsettledConfirmedAmount: number;
  totalRefundedAmount: number;
  totalFeesAmount: number;
  transactionCount: number;
  confirmedCount: number;
  pendingCount: number;
  byProvider: Array<{
    provider: string;
    confirmedAmount: number;
    settledAmount: number;
    pendingAmount: number;
    feeAmount: number;
    refundedAmount: number;
    count: number;
  }>;
  byMethod: Array<{
    method: string;
    confirmedAmount: number;
    pendingAmount: number;
    isPhysicalCash: boolean;
    count: number;
  }>;
  updatedAt: string;
}

async function apiFetch<T>(url: string, init: RequestInit = {}, authRequired = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };

  if (authRequired) {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Sessão expirada. Inicie sessão novamente.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(url, { ...init, headers });
  const data = (await resp.json().catch(() => ({}))) as T & { message?: string };
  if (!resp.ok) {
    throw new Error(data.message || `Falha na comunicação com o servidor (HTTP ${resp.status}).`);
  }
  return data;
}

export const paymentHubApi = {
  listProviders: () => apiFetch<{ providers: HubProviderCatalog[] }>('/api/payments/providers', {}, false),

  listConnections: (orgId: string, branchId?: string) =>
    apiFetch<{ connections: HubConnection[] }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/connections${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ''}`,
    ),

  configureConnection: (
    orgId: string,
    payload: {
      provider: HubProviderId;
      branchId?: string;
      authFlow: HubAuthFlow;
      environment: HubEnvironment;
      accountLabel: string;
      credentials: Record<string, string>;
    },
  ) =>
    apiFetch<{ connection: HubConnection }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/connections`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  rotateConnection: (orgId: string, connectionId: string, credentials: Record<string, string>) =>
    apiFetch<{ connection: HubConnection }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/connections/${encodeURIComponent(connectionId)}/rotate`,
      { method: 'POST', body: JSON.stringify({ credentials }) },
    ),

  testConnection: (orgId: string, connectionId: string) =>
    apiFetch<{ connection: HubConnection }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/connections/${encodeURIComponent(connectionId)}/test`,
      { method: 'POST' },
    ),

  disconnectConnection: (orgId: string, connectionId: string) =>
    apiFetch<{ connection: HubConnection }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/connections/${encodeURIComponent(connectionId)}`,
      { method: 'DELETE' },
    ),

  listIntents: (orgId: string) =>
    apiFetch<{ intents: HubIntent[]; payments: HubPayment[] }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/intents`,
    ),

  createSalePayments: (
    orgId: string,
    payload: {
      saleId: string;
      saleReceiptNumber?: string;
      branchId?: string;
      currency: string;
      isOffline?: boolean;
      allocations: Array<{
        method: HubMethodType;
        provider?: HubProviderId;
        amount: number;
        customerPhone?: string;
        idempotencyKey?: string;
        manualConfirmationAllowed?: boolean;
      }>;
    },
  ) =>
    apiFetch<{ saleId: string; intents: HubIntent[] }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/intents`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  queryIntentStatus: (orgId: string, intentId: string) =>
    apiFetch<{ intent: HubIntent }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/intents/${encodeURIComponent(intentId)}/query`,
      { method: 'POST' },
    ),

  confirmManualIntent: (orgId: string, intentId: string, referenceNote: string) =>
    apiFetch<{ intent: HubIntent }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/intents/${encodeURIComponent(intentId)}/confirm-manual`,
      { method: 'POST', body: JSON.stringify({ referenceNote }) },
    ),

  requestRefund: (orgId: string, payload: { paymentId: string; amount: number; reason: string }) =>
    apiFetch<{ refund: HubRefund }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/refunds`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  listSettlements: (orgId: string) =>
    apiFetch<{ settlements: HubSettlement[] }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/settlements`,
    ),

  listEvents: (orgId: string) =>
    apiFetch<{ events: HubEvent[] }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/events`,
    ),

  getDashboardMetrics: (orgId: string, currency: string) =>
    apiFetch<{ metrics: HubDashboardMetrics }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/dashboard?currency=${encodeURIComponent(currency)}`,
    ),

  listReconciliationRuns: (orgId: string) =>
    apiFetch<{ runs: HubReconciliationRun[] }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/reconciliation`,
    ),

  runReconciliation: (
    orgId: string,
    sales: Array<{ saleId: string; receiptNumber?: string; total: number; currency: string; branchId?: string }>,
  ) =>
    apiFetch<{ run: HubReconciliationRun }>(
      `/api/payments/orgs/${encodeURIComponent(orgId)}/reconciliation/run`,
      { method: 'POST', body: JSON.stringify({ sales }) },
    ),
};
