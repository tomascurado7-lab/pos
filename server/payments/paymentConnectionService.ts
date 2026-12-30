import type {
  AuthFlowType,
  OrgAuthContext,
  PaymentConnection,
  PaymentEnvironment,
  PaymentProviderId,
} from './types';
import { PaymentError } from './types';
import { PaymentStore, makeServerId } from './store';
import { PaymentSecretVault } from './vault';
import { ProviderRegistry } from './adapters/registry';
import { assertNoForbiddenCredentialKeys } from './adapters/base';

export interface ConfigureConnectionInput {
  provider: PaymentProviderId;
  branchId?: string;
  authFlow: AuthFlowType;
  environment: PaymentEnvironment;
  accountLabel: string;
  credentials: Record<string, string>;
}

/**
 * PaymentConnectionService:
 * - Configures, rotates, tests, and revokes merchant-owned provider connections
 * - Never exposes plaintext credentials outside server-side execution
 * - Never marks a provider as 'connected' without a valid live connection test
 */
export class PaymentConnectionService {
  constructor(
    private readonly store: PaymentStore,
    private readonly vault: PaymentSecretVault,
    private readonly registry: ProviderRegistry,
  ) {}

  private assertCanManage(ctx: OrgAuthContext): void {
    if (!ctx.canManagePayments) {
      throw new PaymentError(
        'FORBIDDEN',
        'Apenas o proprietário ou gestor autorizado pode configurar ou alterar contas de pagamento.',
        403,
      );
    }
  }

  public listConnections(ctx: OrgAuthContext, branchId?: string): PaymentConnection[] {
    return this.store.listConnections(ctx.orgId, branchId).map((conn) => ({
      ...conn,
      secretMeta: this.vault.getMetadata(ctx.orgId, conn.secretRefId),
    }));
  }

  public async connectOrConfigure(
    ctx: OrgAuthContext,
    input: ConfigureConnectionInput,
  ): Promise<PaymentConnection> {
    this.assertCanManage(ctx);
    const adapter = this.registry.get(input.provider);

    if (!adapter.catalog.authFlows.includes(input.authFlow)) {
      throw new PaymentError(
        'UNSUPPORTED_AUTH_FLOW',
        `O método de autorização "${input.authFlow}" não é suportado por ${adapter.catalog.name}.`,
        400,
      );
    }

    if (input.environment !== 'sandbox' && input.environment !== 'production') {
      throw new PaymentError('INVALID_ENVIRONMENT', 'Ambiente deve ser sandbox ou production.', 400);
    }

    assertNoForbiddenCredentialKeys(input.credentials);
    adapter.validateCredentialsInput(input.credentials);

    const existing = this.store.findConnectionByProvider(
      ctx.orgId,
      input.provider,
      input.branchId,
    );
    const connectionId = existing?.id ?? makeServerId('conn');
    const now = new Date().toISOString();

    const { secretRefId, meta } = this.vault.storeSecret(
      ctx.orgId,
      connectionId,
      input.credentials,
      existing?.secretRefId,
    );

    const merchantAccountRef = (
      input.credentials.serviceProviderCode ||
      input.credentials.merchantId ||
      input.credentials.clientId ||
      ''
    ).trim();

    const connection: PaymentConnection = {
      id: connectionId,
      orgId: ctx.orgId,
      branchId: input.branchId || undefined,
      provider: input.provider,
      authFlow: input.authFlow,
      environment: input.environment,
      // Rule 14: NEVER mark connected before a valid live handshake!
      status: 'pending_verification',
      accountLabel: (input.accountLabel || `${adapter.catalog.shortName} (${input.environment})`).slice(0, 80),
      merchantAccountRef,
      webhookSecretConfigured: Boolean(input.credentials.webhookSecret?.trim()),
      secretRefId,
      secretMeta: meta,
      createdByUid: existing?.createdByUid ?? ctx.user.uid,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    this.store.upsertConnection(connection);

    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: ctx.orgId,
      provider: input.provider,
      connectionId,
      eventType: existing ? 'connection_rotated' : 'connection_configured',
      statusAfter: connection.status,
      summary: existing
        ? `Credenciais de ${adapter.catalog.shortName} atualizadas/rotacionadas (v${meta.keyVersion}).`
        : `Ligação ${adapter.catalog.shortName} configurada (${input.environment}), aguardando teste de verificação.`,
      sanitizedPayload: {
        environment: input.environment,
        keyVersion: meta.keyVersion,
        configuredFieldsCount: meta.configuredFields.length,
        hasWebhookSecret: connection.webhookSecretConfigured,
      },
      createdAt: now,
    });

    return connection;
  }

  public async rotateCredentials(
    ctx: OrgAuthContext,
    connectionId: string,
    newCredentials: Record<string, string>,
  ): Promise<PaymentConnection> {
    this.assertCanManage(ctx);
    const conn = this.store.getConnection(ctx.orgId, connectionId);
    if (!conn) {
      throw new PaymentError('CONNECTION_NOT_FOUND', 'Ligação de pagamento não encontrada.', 404);
    }
    return this.connectOrConfigure(ctx, {
      provider: conn.provider,
      branchId: conn.branchId,
      authFlow: conn.authFlow,
      environment: conn.environment,
      accountLabel: conn.accountLabel,
      credentials: newCredentials,
    });
  }

  public async testConnection(
    ctx: OrgAuthContext,
    connectionId: string,
  ): Promise<PaymentConnection> {
    this.assertCanManage(ctx);
    const conn = this.store.getConnection(ctx.orgId, connectionId);
    if (!conn) {
      throw new PaymentError('CONNECTION_NOT_FOUND', 'Ligação de pagamento não encontrada.', 404);
    }
    if (!conn.secretRefId) {
      throw new PaymentError('NO_CREDENTIALS', 'Sem credenciais configuradas para testar.', 400);
    }
    const creds = this.vault.readSecret(ctx.orgId, conn.secretRefId);
    if (!creds) {
      throw new PaymentError('SECRET_REVOKED', 'As credenciais desta ligação foram revogadas.', 400);
    }

    const adapter = this.registry.get(conn.provider);
    const result = await adapter.testConnection(conn.environment, creds);
    const now = new Date().toISOString();

    const updated: PaymentConnection = {
      ...conn,
      status: result.status,
      lastTestedAt: now,
      lastTestStatus: result.testStatus,
      lastTestMessage: result.message,
      secretMeta: this.vault.getMetadata(ctx.orgId, conn.secretRefId),
      updatedAt: now,
    };

    this.store.upsertConnection(updated);
    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: ctx.orgId,
      provider: conn.provider,
      connectionId: conn.id,
      eventType: 'connection_tested',
      statusAfter: result.status,
      summary: `Teste de conexão ${adapter.catalog.shortName}: ${result.testStatus}.`,
      sanitizedPayload: { ok: result.ok, status: result.status },
      createdAt: now,
    });

    return updated;
  }

  public disconnect(ctx: OrgAuthContext, connectionId: string): PaymentConnection {
    this.assertCanManage(ctx);
    const conn = this.store.getConnection(ctx.orgId, connectionId);
    if (!conn) {
      throw new PaymentError('CONNECTION_NOT_FOUND', 'Ligação de pagamento não encontrada.', 404);
    }
    const revokedMeta = this.vault.revokeSecret(ctx.orgId, conn.secretRefId);
    const now = new Date().toISOString();

    const updated: PaymentConnection = {
      ...conn,
      status: 'disconnected',
      webhookSecretConfigured: false,
      secretMeta: revokedMeta,
      lastTestMessage: 'Credenciais revogadas e removidas do cofre.',
      updatedAt: now,
    };
    this.store.upsertConnection(updated);
    this.store.appendEvent({
      id: makeServerId('evt'),
      orgId: ctx.orgId,
      provider: conn.provider,
      connectionId: conn.id,
      eventType: 'connection_revoked',
      statusAfter: 'disconnected',
      summary: `Ligação ${conn.provider} desconectada e segredos revogados.`,
      createdAt: now,
    });

    return updated;
  }
}
