import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { createPaymentHub } from '../server/payments/routes';
import type {
  ChargeRequestInput,
  ChargeRequestResult,
  ConnectionTestResult,
  PaymentProviderAdapter,
  RefundRequestInput,
  RefundRequestResult,
  StatusQueryInput,
  StatusQueryResult,
  WebhookVerificationInput,
  WebhookVerificationResult,
} from '../server/payments/adapters/base';
import { getHeaderValue, verifyHmacSignature } from '../server/payments/adapters/base';
import type { OrgAuthContext, PaymentEnvironment, ProviderCatalogEntry } from '../server/payments/types';

function makeCtx(orgId: string, role = 'owner', uid = 'user_owner'): OrgAuthContext {
  return {
    user: { uid, email: `${uid}@teste.mz`, emailVerified: true, displayName: uid },
    orgId,
    role,
    isOwner: role === 'owner',
    canManagePayments: role === 'owner' || role === 'manager',
    canProcessSales: role !== 'kitchen',
    canRefund: role === 'owner' || role === 'manager',
  };
}

function signBody(body: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');
}

/**
 * Controlled test-double adapter strictly used ONLY inside unit tests
 * to verify orchestration logic (timeout, webhooks, idempotency, refunds, rotation).
 */
class TestDoubleMpesaAdapter implements PaymentProviderAdapter {
  public readonly id = 'mpesa' as const;
  public mode: 'ok' | 'invalid_creds' | 'declined' | 'timeout' = 'ok';
  public queryStatus: StatusQueryResult['status'] = 'confirmed';
  public readonly catalog: ProviderCatalogEntry = {
    id: 'mpesa',
    name: 'M-Pesa Test Harness',
    shortName: 'M-Pesa',
    category: 'mobile_money',
    description: 'Harness de teste automatizado',
    authFlows: ['api_credentials'],
    supportsWebhooks: true,
    supportsPolling: true,
    supportsRefunds: true,
    supportsPartialRefunds: true,
    supportedCurrencies: ['MZN'],
    approvedEnvironments: {
      sandbox: 'https://api.sandbox.vm.co.mz:18352',
      production: 'https://api.vm.co.mz:18352',
    },
    fields: [
      { key: 'apiKey', label: 'API Key', type: 'password', required: true, placeholder: '', helpText: '' },
      { key: 'publicKey', label: 'Public Key', type: 'textarea', required: true, placeholder: '', helpText: '' },
      { key: 'serviceProviderCode', label: 'Service Provider Code', type: 'text', required: true, placeholder: '', helpText: '' },
      { key: 'webhookSecret', label: 'Webhook Secret', type: 'password', required: false, placeholder: '', helpText: '' },
    ],
    documentationNote: '',
    securityNote: '',
    logoKey: 'mpesa',
  };

  public validateCredentialsInput(credentials: Record<string, string>): void {
    if (!credentials.apiKey || !credentials.publicKey || !credentials.serviceProviderCode) {
      throw new Error('Campos obrigatórios em falta.');
    }
  }

  public async testConnection(
    _environment: PaymentEnvironment,
    credentials: Record<string, string>,
  ): Promise<ConnectionTestResult> {
    if (this.mode === 'invalid_creds' || credentials.apiKey === 'bad') {
      return { ok: false, status: 'invalid_credentials', testStatus: 'invalid_credentials', message: 'Credenciais inválidas.' };
    }
    return { ok: true, status: 'connected', testStatus: 'ok', message: 'Handshake válido.' };
  }

  public async initiateCharge(input: ChargeRequestInput): Promise<ChargeRequestResult> {
    if (this.mode === 'declined') {
      return { status: 'declined', providerRawStatus: 'INS-2006', failureMessage: 'Saldo insuficiente.' };
    }
    if (this.mode === 'timeout') {
      return { status: 'under_review', providerRawStatus: 'INS-9', failureCode: 'timeout', failureMessage: 'Timeout.' };
    }
    return {
      status: 'pending',
      externalTransactionId: `ext_${input.intent.reference}`,
      providerRawStatus: 'INS-0',
    };
  }

  public async queryTransactionStatus(input: StatusQueryInput): Promise<StatusQueryResult> {
    return {
      status: this.queryStatus,
      externalTransactionId: input.intent.externalTransactionId ?? `ext_${input.intent.reference}`,
      feeAmount: this.queryStatus === 'confirmed' ? 15 : 0,
    };
  }

  public async requestRefund(_input: RefundRequestInput): Promise<RefundRequestResult> {
    return { status: 'confirmed', externalRefundId: 'rev_001', message: 'Reversão confirmada.' };
  }

  public verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const sig = getHeaderValue(input.headers, 'x-mpesa-signature');
    if (!verifyHmacSignature(input.rawBody, sig, input.webhookSecret)) {
      return { valid: false, reason: 'Assinatura inválida.' };
    }
    const b = input.parsedBody;
    return {
      valid: true,
      externalEventId: String(b.eventId ?? ''),
      externalTransactionId: String(b.transactionId ?? ''),
      reference: String(b.reference ?? ''),
      amount: Number(b.amount ?? 0),
      currency: String(b.currency ?? 'MZN'),
      recipientAccountRef: String(b.serviceProviderCode ?? ''),
      providerStatus: String(b.status ?? 'confirmed'),
      mappedStatus: (String(b.status ?? 'confirmed') as WebhookVerificationResult['mappedStatus']),
      feeAmount: typeof b.feeAmount === 'number' ? b.feeAmount : 15,
      requiresRequery: false,
    };
  }
}

describe('BYO Payment Gateway Hub — 17 mandatory verification scenarios', () => {
  function setup() {
    const hub = createPaymentHub({
      vaultKey: 'test-master-vault-key-32-bytes-minimum!!',
      vaultFilePath: null,
      storeFilePath: null,
    });
    const fakeMpesa = new TestDoubleMpesaAdapter();
    hub.registry.register(fakeMpesa);
    return { hub, fakeMpesa };
  }

  it('1-3. Connection sandbox, invalid credentials, PIN/endpoint rejection, and honest status', async () => {
    const { hub, fakeMpesa } = setup();
    const orgA = makeCtx('org_A');

    // Blocks forbidden financial PIN field
    await assert.rejects(() =>
      hub.connections.connectOrConfigure(orgA, {
        provider: 'mpesa',
        authFlow: 'api_credentials',
        environment: 'sandbox',
        accountLabel: 'Loja A',
        credentials: { apiKey: 'k1', publicKey: 'pk', serviceProviderCode: '171717', pin: '1234' } as Record<string, string>,
      }),
    );

    // Blocks arbitrary endpoint URL override
    await assert.rejects(() =>
      hub.connections.connectOrConfigure(orgA, {
        provider: 'mpesa',
        authFlow: 'api_credentials',
        environment: 'sandbox',
        accountLabel: 'Loja A',
        credentials: { apiKey: 'k1', publicKey: 'pk', serviceProviderCode: '171717', baseUrl: 'http://127.0.0.1' } as Record<string, string>,
      }),
    );

    // Newly configured connection stays pending_verification (never connected before test!)
    const conn = await hub.connections.connectOrConfigure(orgA, {
      provider: 'mpesa',
      authFlow: 'api_credentials',
      environment: 'sandbox',
      accountLabel: 'Loja A M-Pesa',
      credentials: { apiKey: 'bad', publicKey: 'RSA_PUB', serviceProviderCode: '171717', webhookSecret: 'whsec_A' },
    });
    assert.equal(conn.status, 'pending_verification');

    // Test invalid credentials -> invalid_credentials
    fakeMpesa.mode = 'invalid_creds';
    const invalidTest = await hub.connections.testConnection(orgA, conn.id);
    assert.equal(invalidTest.status, 'invalid_credentials');

    // Rotate credentials and verify handshake -> connected
    const rotated = await hub.connections.rotateCredentials(orgA, conn.id, {
      apiKey: 'valid_key_v2',
      publicKey: 'RSA_PUB_V2',
      serviceProviderCode: '171717',
      webhookSecret: 'whsec_A_v2',
    });
    assert.equal(rotated.secretMeta.keyVersion, 2);
    assert.equal(rotated.status, 'pending_verification');

    fakeMpesa.mode = 'ok';
    const okTest = await hub.connections.testConnection(orgA, conn.id);
    assert.equal(okTest.status, 'connected');
  });

  it('4-8. Payment success, declined, timeout (under_review), duplicate webhook idempotency & forged webhook rejection', async () => {
    const { hub, fakeMpesa } = setup();
    const orgA = makeCtx('org_A');

    const conn = await hub.connections.connectOrConfigure(orgA, {
      provider: 'mpesa',
      authFlow: 'api_credentials',
      environment: 'sandbox',
      accountLabel: 'Loja A',
      credentials: { apiKey: 'k_ok', publicKey: 'pk_ok', serviceProviderCode: '171717', webhookSecret: 'secret_123' },
    });
    await hub.connections.testConnection(orgA, conn.id);

    // 4. Charge initiation NEVER returns confirmed immediately
    const resOk = await hub.payments.createSalePayments(orgA, {
      saleId: 'sale_1',
      saleReceiptNumber: 'VD-001',
      currency: 'MZN',
      allocations: [{ method: 'mpesa', amount: 1000, customerPhone: '258841234567' }],
      callbackBaseUrl: 'https://pos.exemplo',
    });
    const intentOk = resOk.intents[0];
    assert.equal(intentOk.status, 'pending');

    // 8. Forged webhook with wrong signature is rejected
    const payload = JSON.stringify({
      eventId: 'evt_100',
      transactionId: intentOk.externalTransactionId,
      reference: intentOk.reference,
      amount: 1000,
      currency: 'MZN',
      serviceProviderCode: '171717',
      status: 'confirmed',
      feeAmount: 15,
    });
    const forged = await hub.webhooks.handleWebhook({
      provider: 'mpesa',
      headers: { 'x-mpesa-signature': 'wrong_sig' },
      rawBody: payload,
      parsedBody: JSON.parse(payload),
    });
    assert.equal(forged.accepted, false);
    assert.equal(forged.status, 401);

    // Valid webhook confirms payment
    const validSig = signBody(payload, 'secret_123');
    const wh1 = await hub.webhooks.handleWebhook({
      provider: 'mpesa',
      headers: { 'x-mpesa-signature': validSig },
      rawBody: payload,
      parsedBody: JSON.parse(payload),
    });
    assert.equal(wh1.accepted, true);
    assert.equal(wh1.statusAfter, 'confirmed');

    // 7. Duplicate webhook NEVER duplicates payment
    const wh2 = await hub.webhooks.handleWebhook({
      provider: 'mpesa',
      headers: { 'x-mpesa-signature': validSig },
      rawBody: payload,
      parsedBody: JSON.parse(payload),
    });
    assert.equal(wh2.duplicate, true);
    assert.equal(hub.store.listPayments('org_A').length, 1);

    // 5. Declined payment
    fakeMpesa.mode = 'declined';
    const declined = await hub.payments.createSalePayments(orgA, {
      saleId: 'sale_2',
      currency: 'MZN',
      allocations: [{ method: 'mpesa', amount: 300 }],
      callbackBaseUrl: 'https://pos.exemplo',
    });
    assert.equal(declined.intents[0].status, 'declined');

    // 6. Timeout goes to under_review (never assumes immediate failure)
    fakeMpesa.mode = 'timeout';
    const timedOut = await hub.payments.createSalePayments(orgA, {
      saleId: 'sale_3',
      currency: 'MZN',
      allocations: [{ method: 'mpesa', amount: 500 }],
      callbackBaseUrl: 'https://pos.exemplo',
    });
    assert.equal(timedOut.intents[0].status, 'under_review');
  });

  it('9-17. Mixed/split (500 cash + 1000 M-Pesa), partial, refunds, multi-tenant isolation, dashboard, reconciliation, offline, and rotation', async () => {
    const { hub, fakeMpesa } = setup();
    const orgA = makeCtx('org_A', 'owner', 'owner_A');
    const orgB = makeCtx('org_B', 'owner', 'owner_B');
    const cashierA = makeCtx('org_A', 'cashier', 'cashier_A');

    const connA = await hub.connections.connectOrConfigure(orgA, {
      provider: 'mpesa',
      authFlow: 'api_credentials',
      environment: 'sandbox',
      accountLabel: 'Org A M-Pesa',
      credentials: { apiKey: 'kA', publicKey: 'pA', serviceProviderCode: '111111', webhookSecret: 'secA' },
    });
    await hub.connections.testConnection(orgA, connA.id);

    // Cashier cannot reconfigure merchant destination account
    await assert.rejects(() =>
      hub.connections.connectOrConfigure(cashierA, {
        provider: 'mpesa',
        authFlow: 'api_credentials',
        environment: 'sandbox',
        accountLabel: 'Hijack',
        credentials: { apiKey: 'kX', publicKey: 'pX', serviceProviderCode: '999999' },
      }),
    );

    // 11. Mixed payment: 1500 MT sale (500 MT cash + 1000 MT M-Pesa)
    const mixed = await hub.payments.createSalePayments(orgA, {
      saleId: 'sale_mixed_1500',
      saleReceiptNumber: 'VD-1500',
      currency: 'MZN',
      allocations: [
        { method: 'cash', amount: 500 },
        { method: 'mpesa', amount: 1000, customerPhone: '258841112223' },
      ],
      callbackBaseUrl: 'https://pos.exemplo',
    });
    assert.equal(mixed.allocations.length, 2);
    const mpesaIntent = mixed.intents.find((i) => i.method === 'mpesa')!;
    // Confirm M-Pesa via polling query
    fakeMpesa.queryStatus = 'confirmed';
    await hub.payments.queryIntentStatus(orgA, mpesaIntent.id);

    // 10. Partial payment sale (500 paid of 1000 total)
    await hub.payments.createSalePayments(orgA, {
      saleId: 'sale_partial',
      saleReceiptNumber: 'VD-PART',
      currency: 'MZN',
      allocations: [{ method: 'cash', amount: 500 }],
      callbackBaseUrl: 'https://pos.exemplo',
    });

    // 16. Offline mode never starts API charge or fakes confirmation
    const offline = await hub.payments.createSalePayments(orgA, {
      saleId: 'sale_offline',
      saleReceiptNumber: 'VD-OFF',
      currency: 'MZN',
      isOffline: true,
      allocations: [{ method: 'mpesa', amount: 400 }],
      callbackBaseUrl: 'https://pos.exemplo',
    });
    assert.equal(offline.intents[0].status, 'pending');
    assert.equal(offline.intents[0].requiresServerVerification, true);

    // 9. Partial refund on M-Pesa payment
    const mpesaPay = hub.store.findPaymentByIntent('org_A', mpesaIntent.id)!;
    const refund = await hub.payments.requestRefund(orgA, {
      paymentId: mpesaPay.id,
      amount: 200,
      reason: 'Devolução parcial',
    });
    assert.equal(refund.status, 'confirmed');

    // Record settlement for M-Pesa payment
    hub.ledger.recordSettlement({
      orgId: 'org_A',
      connectionId: connA.id,
      provider: 'mpesa',
      batchReference: 'STL-01',
      paymentIds: [mpesaPay.id],
      feeAmount: 15,
      currency: 'MZN',
    });

    // 14. Dashboard distinguishes cash vs digital, confirmed vs settled, refunds, fees, pending
    const metrics = hub.ledger.getDashboardMetrics('org_A', 'MZN');
    assert.equal(metrics.totalPhysicalCashConfirmed, 1000); // 500 + 500 (never includes M-Pesa!)
    assert.equal(metrics.totalDigitalAndBankConfirmed, 800); // 1000 - 200 refund
    assert.equal(metrics.totalPendingAmount, 400); // offline electronic pending
    assert.equal(metrics.totalRefundedAmount, 200);
    assert.equal(metrics.totalFeesAmount, 15);
    assert.equal(metrics.totalSettledAmount, 785); // 800 - 15 fee

    // 15. Reconciliation detects partial mismatch & offline pending without deleting prior records
    const recon = hub.reconciliation.runReconciliation(orgA, {
      sales: [
        { saleId: 'sale_mixed_1500', receiptNumber: 'VD-1500', total: 1500, currency: 'MZN' },
        { saleId: 'sale_partial', receiptNumber: 'VD-PART', total: 1000, currency: 'MZN' },
        { saleId: 'sale_offline', receiptNumber: 'VD-OFF', total: 400, currency: 'MZN' },
      ],
    });
    assert.ok(recon.divergenceCount >= 2);
    assert.equal(hub.store.listPayments('org_A').length, 3); // zero deletions

    // 12-13. Strict multi-tenant isolation: org_B sees zero org_A data
    assert.equal(hub.connections.listConnections(orgB).length, 0);
    assert.equal(hub.store.listPayments('org_B').length, 0);
    assert.equal(hub.ledger.getDashboardMetrics('org_B').totalConfirmedReceived, 0);
    await assert.rejects(() => hub.connections.testConnection(orgB, connA.id));

    // 17. Disconnect revokes secrets cleanly
    const disc = hub.connections.disconnect(orgA, connA.id);
    assert.equal(disc.status, 'disconnected');
    assert.equal(disc.secretMeta.hasCredentials, false);
    assert.equal(hub.vault.readSecret('org_A', connA.secretRefId!), null);
  });
});
