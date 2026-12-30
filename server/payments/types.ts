export type PaymentProviderId =
  | 'mpesa'
  | 'emola'
  | 'mkesh'
  | 'bank_gateway'
  | 'custom_approved';

export type PaymentMethodType =
  | 'cash'
  | 'mpesa'
  | 'emola'
  | 'mkesh'
  | 'card'
  | 'transfer'
  | 'credit';

export type PaymentEnvironment = 'sandbox' | 'production';

export type ConnectionStatus =
  | 'disconnected'
  | 'pending_verification'
  | 'connected'
  | 'invalid_credentials'
  | 'error'
  | 'disabled';

export type PaymentIntentStatus =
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

export type AuthFlowType = 'oauth' | 'api_credentials';

export interface ProviderCredentialField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'textarea';
  required: boolean;
  placeholder: string;
  helpText: string;
}

export interface ProviderCatalogEntry {
  id: PaymentProviderId;
  name: string;
  shortName: string;
  category: 'mobile_money' | 'bank_gateway' | 'approved_partner';
  description: string;
  authFlows: AuthFlowType[];
  supportsWebhooks: boolean;
  supportsPolling: boolean;
  supportsRefunds: boolean;
  supportsPartialRefunds: boolean;
  supportedCurrencies: string[];
  approvedEnvironments: Record<PaymentEnvironment, string>;
  fields: ProviderCredentialField[];
  documentationNote: string;
  securityNote: string;
  logoKey: PaymentProviderId;
}

export interface SecretMetadata {
  hasCredentials: boolean;
  configuredFields: string[];
  maskedPreviews: Record<string, string>;
  keyVersion: number;
  rotatedAt?: string;
  revokedAt?: string;
}

// 1. payment_connections
export interface PaymentConnection {
  id: string;
  orgId: string;
  branchId?: string;
  provider: PaymentProviderId;
  authFlow: AuthFlowType;
  environment: PaymentEnvironment;
  status: ConnectionStatus;
  accountLabel: string;
  merchantAccountRef: string;
  webhookSecretConfigured: boolean;
  secretRefId?: string;
  secretMeta: SecretMetadata;
  lastTestedAt?: string;
  lastTestStatus?: 'ok' | 'invalid_credentials' | 'unreachable' | 'pending_verification' | 'error';
  lastTestMessage?: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// 2. payment_intents
export interface PaymentIntent {
  id: string;
  orgId: string;
  branchId?: string;
  saleId: string;
  saleReceiptNumber?: string;
  connectionId?: string;
  provider?: PaymentProviderId;
  method: PaymentMethodType;
  amount: number;
  currency: string;
  customerPhone?: string;
  reference: string;
  idempotencyKey: string;
  externalTransactionId?: string;
  recipientAccountRef?: string;
  status: PaymentIntentStatus;
  isOfflineManual: boolean;
  requiresServerVerification: boolean;
  failureCode?: string;
  failureMessage?: string;
  providerRawStatus?: string;
  pollAttempts: number;
  lastPolledAt?: string;
  confirmedAt?: string;
  expiresAt?: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// 3. payments (confirmed/ledger-backed financial records)
export interface PaymentRecord {
  id: string;
  orgId: string;
  branchId?: string;
  saleId: string;
  intentId: string;
  connectionId?: string;
  provider: PaymentProviderId | 'manual';
  method: PaymentMethodType;
  amount: number;
  feeAmount: number;
  netAmount: number;
  refundedAmount: number;
  currency: string;
  externalTransactionId?: string;
  reference: string;
  recipientAccountRef?: string;
  status: PaymentIntentStatus;
  settlementStatus: 'unsettled' | 'settled' | 'not_applicable';
  isPhysicalCash: boolean;
  verifiedByServer: boolean;
  confirmedAt: string;
  settledAt?: string;
  createdAt: string;
  updatedAt: string;
}

// 4. payment_events (append-only audit log — zero secrets)
export interface PaymentEvent {
  id: string;
  orgId: string;
  provider: PaymentProviderId | 'manual';
  connectionId?: string;
  intentId?: string;
  paymentId?: string;
  eventType:
    | 'connection_configured'
    | 'connection_rotated'
    | 'connection_revoked'
    | 'connection_tested'
    | 'intent_created'
    | 'charge_requested'
    | 'charge_timeout'
    | 'status_queried'
    | 'webhook_received'
    | 'webhook_rejected'
    | 'webhook_duplicate'
    | 'payment_confirmed'
    | 'payment_declined'
    | 'payment_expired'
    | 'payment_cancelled'
    | 'payment_reversed'
    | 'refund_processed'
    | 'reconciliation_completed';
  externalEventId?: string;
  idempotencyKey?: string;
  signatureValid?: boolean;
  statusAfter?: string;
  summary: string;
  sanitizedPayload?: Record<string, string | number | boolean | null>;
  createdAt: string;
}

// 5. sale_payment_allocations (supports single, split/mixed, and partial payments)
export interface SalePaymentAllocation {
  id: string;
  orgId: string;
  branchId?: string;
  saleId: string;
  intentId: string;
  paymentId?: string;
  method: PaymentMethodType;
  provider: PaymentProviderId | 'manual';
  allocatedAmount: number;
  currency: string;
  status: PaymentIntentStatus;
  isPhysicalCash: boolean;
  createdAt: string;
  updatedAt: string;
}

// 6. payment_refunds
export interface PaymentRefund {
  id: string;
  orgId: string;
  paymentId: string;
  intentId: string;
  saleId: string;
  provider: PaymentProviderId | 'manual';
  amount: number;
  currency: string;
  reason: string;
  externalRefundId?: string;
  status: 'pending' | 'confirmed' | 'declined' | 'under_review';
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// 7. payment_settlements
export interface PaymentSettlement {
  id: string;
  orgId: string;
  connectionId?: string;
  provider: PaymentProviderId;
  batchReference: string;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  currency: string;
  paymentIds: string[];
  status: 'pending' | 'settled' | 'disputed';
  settledAt?: string;
  createdAt: string;
}

export interface ReconciliationDivergence {
  id: string;
  kind:
    | 'missing_payment'
    | 'amount_mismatch'
    | 'unsettled_confirmed'
    | 'provider_status_mismatch'
    | 'refund_mismatch'
    | 'fee_mismatch'
    | 'offline_pending_verification';
  severity: 'info' | 'warning' | 'critical';
  saleId?: string;
  intentId?: string;
  paymentId?: string;
  expectedAmount?: number;
  actualAmount?: number;
  currency: string;
  message: string;
}

// 8. payment_reconciliation_runs
export interface PaymentReconciliationRun {
  id: string;
  orgId: string;
  trigger: 'manual' | 'automatic';
  periodStart: string;
  periodEnd: string;
  totalSalesPos: number;
  totalPaymentsRecorded: number;
  totalProviderTransactions: number;
  totalSettled: number;
  totalRefunds: number;
  totalFees: number;
  divergenceCount: number;
  divergences: ReconciliationDivergence[];
  status: 'ok' | 'divergences_found' | 'error';
  createdByUid: string;
  createdAt: string;
}

export interface PaymentSaleSummaryInput {
  saleId: string;
  receiptNumber?: string;
  total: number;
  currency: string;
  branchId?: string;
  createdAt?: string;
}

export interface PaymentDashboardMetrics {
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

export class PaymentError extends Error {
  statusCode: number;
  code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'PaymentError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
}

export interface OrgAuthContext {
  user: AuthUser;
  orgId: string;
  role: string;
  isOwner: boolean;
  canManagePayments: boolean;
  canProcessSales: boolean;
  canRefund: boolean;
}
