import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Landmark,
  Link2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Unplug,
  X,
} from 'lucide-react';
import { formatMoney } from '../../lib/constants';
import {
  paymentHubApi,
  type HubAuthFlow,
  type HubConnection,
  type HubConnectionStatus,
  type HubEnvironment,
  type HubEvent,
  type HubIntent,
  type HubIntentStatus,
  type HubPayment,
  type HubProviderCatalog,
  type HubReconciliationRun,
  type HubSettlement,
} from '../../lib/paymentHubApi';
import type { Organization, Sale } from '../../types/pos';

const CONNECTION_STATUS_LABELS: Record<HubConnectionStatus, { label: string; tone: string }> = {
  disconnected: { label: 'Não conectado', tone: 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50' },
  pending_verification: { label: 'Pendente de verificação', tone: 'text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40' },
  connected: { label: 'Conectado e verificado', tone: 'text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40' },
  invalid_credentials: { label: 'Credenciais inválidas', tone: 'text-red-800 dark:text-red-300 border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40' },
  error: { label: 'Erro de conexão', tone: 'text-red-800 dark:text-red-300 border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40' },
  disabled: { label: 'Desativado', tone: 'text-slate-500 border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900' },
};

const INTENT_STATUS_LABELS: Record<HubIntentStatus, { label: string; tone: string }> = {
  created: { label: 'Criado', tone: 'text-slate-600 dark:text-slate-400' },
  pending: { label: 'Pendente', tone: 'text-amber-700 dark:text-amber-400' },
  confirmed: { label: 'Confirmado', tone: 'text-emerald-700 dark:text-emerald-400' },
  declined: { label: 'Recusado', tone: 'text-red-700 dark:text-red-400' },
  expired: { label: 'Expirado', tone: 'text-slate-500' },
  cancelled: { label: 'Cancelado', tone: 'text-slate-500' },
  refunded: { label: 'Reembolsado', tone: 'text-indigo-700 dark:text-indigo-400' },
  partially_refunded: { label: 'Parcialmente reembolsado', tone: 'text-indigo-700 dark:text-indigo-400' },
  reversed: { label: 'Revertido', tone: 'text-red-700 dark:text-red-400' },
  under_review: { label: 'Em análise', tone: 'text-amber-700 dark:text-amber-400' },
};

function ProviderLogo({ id }: { id: HubProviderCatalog['logoKey'] }) {
  const styles: Record<HubProviderCatalog['logoKey'], { bg: string; fg: string; text: string; icon: React.ReactNode }> = {
    mpesa: { bg: 'bg-red-600', fg: 'text-white', text: 'MP', icon: <Smartphone className="w-4 h-4" /> },
    emola: { bg: 'bg-orange-500', fg: 'text-white', text: 'EM', icon: <Smartphone className="w-4 h-4" /> },
    mkesh: { bg: 'bg-sky-600', fg: 'text-white', text: 'MK', icon: <Smartphone className="w-4 h-4" /> },
    bank_gateway: { bg: 'bg-slate-900 dark:bg-slate-100', fg: 'text-white dark:text-slate-900', text: 'BK', icon: <Landmark className="w-4 h-4" /> },
    custom_approved: { bg: 'bg-emerald-700', fg: 'text-white', text: 'PR', icon: <Link2 className="w-4 h-4" /> },
  };
  const s = styles[id];
  return (
    <div
      aria-hidden="true"
      className={`w-10 h-10 rounded-lg ${s.bg} ${s.fg} flex items-center justify-center shrink-0 font-display font-bold text-xs`}
    >
      {s.icon}
    </div>
  );
}

interface PaymentHubViewProps {
  org: Organization;
  branchId?: string;
  sales: Sale[];
  onRefreshOrg?: () => Promise<void>;
}

export const PaymentHubView: React.FC<PaymentHubViewProps> = ({ org, branchId, sales }) => {
  const cur = org.currency || 'MZN';
  const [tab, setTab] = useState<'providers' | 'transactions' | 'reconciliation' | 'events'>('providers');
  const [providers, setProviders] = useState<HubProviderCatalog[]>([]);
  const [connections, setConnections] = useState<HubConnection[]>([]);
  const [intents, setIntents] = useState<HubIntent[]>([]);
  const [payments, setPayments] = useState<HubPayment[]>([]);
  const [events, setEvents] = useState<HubEvent[]>([]);
  const [settlements, setSettlements] = useState<HubSettlement[]>([]);
  const [runs, setRuns] = useState<HubReconciliationRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  // Modal state
  const [activeProvider, setActiveProvider] = useState<HubProviderCatalog | null>(null);
  const [isRotating, setIsRotating] = useState(false);
  const [environment, setEnvironment] = useState<HubEnvironment>('sandbox');
  const [authFlow, setAuthFlow] = useState<HubAuthFlow>('api_credentials');
  const [accountLabel, setAccountLabel] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});

  // Manual confirm / refund modal
  const [manualIntent, setManualIntent] = useState<HubIntent | null>(null);
  const [manualRef, setManualRef] = useState('');
  const [refundPayment, setRefundPayment] = useState<HubPayment | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [provRes, connRes, txRes, evtRes, stlRes, recRes] = await Promise.all([
        paymentHubApi.listProviders(),
        paymentHubApi.listConnections(org.id, branchId),
        paymentHubApi.listIntents(org.id),
        paymentHubApi.listEvents(org.id),
        paymentHubApi.listSettlements(org.id),
        paymentHubApi.listReconciliationRuns(org.id),
      ]);
      setProviders(provRes.providers);
      setConnections(connRes.connections);
      setIntents(txRes.intents);
      setPayments(txRes.payments);
      setEvents(evtRes.events);
      setSettlements(stlRes.settlements);
      setRuns(recRes.runs);
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível carregar o hub de pagamentos.',
      });
    } finally {
      setLoading(false);
    }
  }, [org.id, branchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openConfigModal = (provider: HubProviderCatalog, existing?: HubConnection, rotate = false) => {
    setActiveProvider(provider);
    setIsRotating(rotate);
    setEnvironment(existing?.environment ?? 'sandbox');
    setAuthFlow(existing?.authFlow ?? provider.authFlows[0]);
    setAccountLabel(existing?.accountLabel ?? `${provider.shortName} · ${org.name}`);
    setFieldValues({});
    setNotice(null);
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProvider) return;
    setBusyId(activeProvider.id);
    setNotice(null);
    try {
      const existing = connections.find((c) => c.provider === activeProvider.id);
      if (isRotating && existing) {
        await paymentHubApi.rotateConnection(org.id, existing.id, fieldValues);
        setNotice({
          kind: 'ok',
          text: `Credenciais de ${activeProvider.shortName} rotacionadas e cifradas no servidor. Execute "Testar conexão" para revalidar.`,
        });
      } else {
        await paymentHubApi.configureConnection(org.id, {
          provider: activeProvider.id,
          branchId,
          authFlow,
          environment,
          accountLabel: accountLabel.trim(),
          credentials: fieldValues,
        });
        setNotice({
          kind: 'warn',
          text: `Configuração ${activeProvider.shortName} guardada cifrada. O estado permanece "Pendente de verificação" até passar num teste válido.`,
        });
      }
      setActiveProvider(null);
      setFieldValues({});
      await loadAll();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao guardar configuração.',
      });
    } finally {
      setBusyId('');
    }
  };

  const handleTest = async (conn: HubConnection) => {
    setBusyId(conn.id);
    setNotice(null);
    try {
      const res = await paymentHubApi.testConnection(org.id, conn.id);
      const c = res.connection;
      setNotice({
        kind: c.status === 'connected' ? 'ok' : c.status === 'pending_verification' ? 'warn' : 'error',
        text: c.lastTestMessage || `Resultado do teste: ${c.status}.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao testar conexão.' });
    } finally {
      setBusyId('');
    }
  };

  const handleDisconnect = async (conn: HubConnection) => {
    setBusyId(conn.id);
    setNotice(null);
    try {
      await paymentHubApi.disconnectConnection(org.id, conn.id);
      setNotice({ kind: 'ok', text: `Ligação ${conn.accountLabel} desconectada e credenciais revogadas.` });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao desconectar.' });
    } finally {
      setBusyId('');
    }
  };

  const handleRunReconciliation = async () => {
    setBusyId('recon');
    setNotice(null);
    try {
      const summary = sales
        .filter((s) => s.status !== 'suspended')
        .map((s) => ({
          saleId: s.id,
          receiptNumber: s.receiptNumber,
          total: s.total,
          currency: cur,
          branchId: s.branchId,
        }));
      const res = await paymentHubApi.runReconciliation(org.id, summary);
      setNotice({
        kind: res.run.divergenceCount === 0 ? 'ok' : 'warn',
        text: `Reconciliação concluída: ${res.run.divergenceCount} divergência(s) registada(s) sem apagar dados anteriores.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao reconciliar.' });
    } finally {
      setBusyId('');
    }
  };

  const handleConfirmManual = async () => {
    if (!manualIntent) return;
    setBusyId(manualIntent.id);
    try {
      await paymentHubApi.confirmManualIntent(org.id, manualIntent.id, manualRef);
      setManualIntent(null);
      setManualRef('');
      setNotice({ kind: 'ok', text: 'Confirmação manual registada no livro de pagamentos.' });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro na confirmação manual.' });
    } finally {
      setBusyId('');
    }
  };

  const handleRefundSubmit = async () => {
    if (!refundPayment) return;
    setBusyId(refundPayment.id);
    try {
      await paymentHubApi.requestRefund(org.id, {
        paymentId: refundPayment.id,
        amount: Number(refundAmount),
        reason: refundReason.trim() || 'Devolução solicitada no POS',
      });
      setRefundPayment(null);
      setRefundAmount('');
      setRefundReason('');
      setNotice({ kind: 'ok', text: 'Pedido de reembolso registado.' });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Erro ao solicitar reembolso.' });
    } finally {
      setBusyId('');
    }
  };

  const copyWebhookUrl = (providerId: HubProviderCatalog['id']) => {
    const url = `${window.location.origin}/api/payments/webhooks/${providerId}`;
    void navigator.clipboard?.writeText(url);
    setNotice({ kind: 'ok', text: `URL de webhook copiado: ${url}` });
  };

  const latestRun = runs[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configurações → Integrações → Métodos de pagamento · Conta própria do comerciante (BYO)
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
            Hub de Pagamentos
          </h1>
        </div>
        <button
          onClick={() => void loadAll()}
          disabled={loading}
          className="press-scale inline-flex items-center gap-2 px-3.5 min-h-[40px] py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Non-custodial trust banner */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <strong className="text-slate-900 dark:text-slate-50">Sem intermediação financeira:</strong>{' '}
          os pagamentos são processados diretamente pela conta contratada pelo seu estabelecimento. As credenciais API ficam cifradas exclusivamente no servidor (AES-256-GCM) e nunca são enviadas ao navegador nem guardadas em `localStorage`.
        </div>
      </div>

      {notice && (
        <div
          className={`animate-banner-in rounded-lg px-4 py-2.5 text-xs border flex items-center justify-between gap-3 ${
            notice.kind === 'ok'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : notice.kind === 'warn'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                : 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Fechar aviso">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {[
          { id: 'providers' as const, label: 'Métodos de pagamento' },
          { id: 'transactions' as const, label: `Transações (${intents.length})` },
          { id: 'reconciliation' as const, label: 'Reconciliação' },
          { id: 'events' as const, label: `Liquidações e auditoria (${events.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-50'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Provider Hub */}
      {tab === 'providers' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {providers.map((prov) => {
            const conn = connections.find((c) => c.provider === prov.id);
            const status = conn?.status ?? 'disconnected';
            const badge = CONNECTION_STATUS_LABELS[status];
            const isConnectedOrConfigured = Boolean(conn && status !== 'disconnected');
            return (
              <div
                key={prov.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <ProviderLogo id={prov.logoKey} />
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                          {prov.name}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={`px-2 py-0.5 rounded-md border font-medium ${badge.tone}`}>
                            {badge.label}
                          </span>
                          {conn && (
                            <span className="font-mono text-slate-500 uppercase">
                              {conn.environment}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {prov.description}
                  </p>

                  {conn?.lastTestMessage && (
                    <p className="text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-slate-600 dark:text-slate-300">
                      {conn.lastTestMessage}
                    </p>
                  )}

                  {conn?.secretMeta.hasCredentials && (
                    <div className="text-[11px] font-mono text-slate-500 space-y-0.5">
                      <p>
                        Conta: {conn.merchantAccountRef || '—'} · Versão chave v{conn.secretMeta.keyVersion}
                      </p>
                      <p>
                        Campos cifrados: {conn.secretMeta.configuredFields.join(', ')}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                    <span className="truncate font-mono">
                      Webhook: /api/payments/webhooks/{prov.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyWebhookUrl(prov.id)}
                      className="press-scale inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      Copiar
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {!isConnectedOrConfigured ? (
                    <button
                      onClick={() => openConfigModal(prov, conn, false)}
                      className="press-scale min-h-[38px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-200"
                    >
                      Conectar
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={busyId === conn!.id}
                        onClick={() => void handleTest(conn!)}
                        className="press-scale inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-emerald-700 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-emerald-800 dark:hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Testar conexão
                      </button>
                      <button
                        onClick={() => openConfigModal(prov, conn, false)}
                        className="press-scale min-h-[38px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Configurar
                      </button>
                      <button
                        onClick={() => openConfigModal(prov, conn, true)}
                        className="press-scale inline-flex items-center gap-1 min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Rotacionar
                      </button>
                      <button
                        disabled={busyId === conn!.id}
                        onClick={() => void handleDisconnect(conn!)}
                        className="press-scale inline-flex items-center gap-1 min-h-[38px] px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                      >
                        <Unplug className="w-3.5 h-3.5" />
                        Desconectar
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Transactions & States */}
      {tab === 'transactions' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold">Intenções de pagamento e estados</h2>
            </div>
            {intents.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                Ainda não existem operações no hub de pagamentos. As vendas concluídas no POS (incluindo pagamentos mistos ou parciais) aparecem aqui automaticamente.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                      <th className="py-3 px-4 font-medium">Referência</th>
                      <th className="py-3 px-4 font-medium">Método / Fornecedor</th>
                      <th className="py-3 px-4 font-medium text-right">Valor</th>
                      <th className="py-3 px-4 font-medium">Estado</th>
                      <th className="py-3 px-4 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {intents.map((it) => {
                      const st = INTENT_STATUS_LABELS[it.status];
                      const pay = payments.find((p) => p.intentId === it.id);
                      return (
                        <tr key={it.id}>
                          <td className="py-3 px-4 font-mono">{it.reference}</td>
                          <td className="py-3 px-4 uppercase">
                            {it.method} {it.provider ? `· ${it.provider}` : ''}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                            {formatMoney(it.amount, it.currency)}
                          </td>
                          <td className={`py-3 px-4 font-medium ${st.tone}`}>
                            {st.label}
                            {it.failureMessage && (
                              <span className="block text-[11px] font-normal text-slate-500 max-w-xs truncate">
                                {it.failureMessage}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {it.status !== 'confirmed' && it.provider && (
                              <button
                                onClick={() =>
                                  void paymentHubApi
                                    .queryIntentStatus(org.id, it.id)
                                    .then(loadAll)
                                }
                                className="underline text-slate-600 dark:text-slate-300"
                              >
                                Consultar estado
                              </button>
                            )}
                            {(it.status === 'pending' || it.status === 'under_review') && (
                              <button
                                onClick={() => {
                                  setManualIntent(it);
                                  setManualRef(it.externalTransactionId || '');
                                }}
                                className="underline text-emerald-700 dark:text-emerald-400"
                              >
                                Confirmar manual
                              </button>
                            )}
                            {pay && pay.amount > pay.refundedAmount && (
                              <button
                                onClick={() => {
                                  setRefundPayment(pay);
                                  setRefundAmount(String((pay.amount - pay.refundedAmount).toFixed(2)));
                                }}
                                className="inline-flex items-center gap-1 underline text-red-700 dark:text-red-400"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Reembolsar
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Reconciliation */}
      {tab === 'reconciliation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Compara vendas POS, pagamentos registados, intenções no fornecedor, liquidações, reembolsos e comissões sem apagar registos anteriores.
            </p>
            <button
              disabled={busyId === 'recon'}
              onClick={() => void handleRunReconciliation()}
              className="press-scale inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'recon' ? 'animate-spin' : ''}`} />
              Executar reconciliação manual
            </button>
          </div>

          {latestRun && (
            <div className="pos-kpi-grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4">
                <p className="text-[11px] text-slate-500">Vendas POS</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(latestRun.totalSalesPos, cur)}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-slate-500">Pagamentos</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(latestRun.totalPaymentsRecorded, cur)}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-slate-500">Liquidado</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{formatMoney(latestRun.totalSettled, cur)}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-slate-500">Reembolsos</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(latestRun.totalRefunds, cur)}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-slate-500">Comissões</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{formatMoney(latestRun.totalFees, cur)}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] text-slate-500">Divergências</p>
                <p className={`mt-1 font-mono text-sm font-semibold tabular-nums ${latestRun.divergenceCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {latestRun.divergenceCount}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold">Divergências da última execução</h2>
            </div>
            {!latestRun ? (
              <p className="p-8 text-center text-xs text-slate-500">
                Execute a primeira reconciliação para comparar vendas, liquidações e comissões.
              </p>
            ) : latestRun.divergences.length === 0 ? (
              <p className="p-8 text-center text-xs text-emerald-700 dark:text-emerald-400">
                Nenhuma divergência encontrada na última execução.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {latestRun.divergences.map((d) => (
                  <div key={d.id} className="px-5 py-3 text-xs flex flex-wrap justify-between gap-2">
                    <span className={d.severity === 'critical' ? 'text-red-700 dark:text-red-400 font-medium' : 'text-slate-700 dark:text-slate-300'}>
                      {d.message}
                    </span>
                    <span className="font-mono text-slate-500 uppercase">{d.severity}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Settlements & Append-Only Audit Events */}
      {tab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold">Liquidações ({settlements.length})</h2>
            </div>
            {settlements.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">Nenhuma liquidação de fornecedor registada ainda.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {settlements.map((s) => (
                  <div key={s.id} className="px-5 py-3 flex justify-between text-xs">
                    <div>
                      <p className="font-mono font-medium">{s.batchReference}</p>
                      <p className="text-slate-500 uppercase">{s.provider} · {s.paymentIds.length} pagos</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">{formatMoney(s.netAmount, s.currency)}</p>
                      <p className="text-slate-500">Comissão: {formatMoney(s.feeAmount, s.currency)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold">Eventos de auditoria (sem segredos)</h2>
            </div>
            {events.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">Sem eventos registados ainda.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto scroll-contain">
                {events.map((ev) => (
                  <div key={ev.id} className="px-5 py-2.5 text-xs">
                    <p className="text-slate-800 dark:text-slate-200">{ev.summary}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {ev.provider} · {ev.eventType} · {new Date(ev.createdAt).toLocaleString('pt-MZ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Connect / Configure / Rotate Provider */}
      {activeProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <form
            onSubmit={(e) => void handleSaveConnection(e)}
            className="w-full max-w-lg max-h-[90dvh] sm:max-h-[85vh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <ProviderLogo id={activeProvider.logoKey} />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    {isRotating ? `Rotacionar credenciais · ${activeProvider.shortName}` : `Configurar ${activeProvider.name}`}
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">{activeProvider.documentationNote}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveProvider(null)}
                aria-label="Fechar"
                className="press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto overflow-x-hidden scroll-contain">
              <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{activeProvider.securityNote}</span>
              </div>

              {!isRotating && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ambiente aprovado
                    </label>
                    <select
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value as HubEnvironment)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    >
                      <option value="sandbox">Sandbox (testes)</option>
                      <option value="production">Produção</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Fluxo de autorização
                    </label>
                    <select
                      value={authFlow}
                      onChange={(e) => setAuthFlow(e.target.value as HubAuthFlow)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    >
                      {activeProvider.authFlows.map((af) => (
                        <option key={af} value={af}>
                          {af === 'oauth' ? 'OAuth da organização' : 'Credenciais API'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Identificação da conta no POS
                    </label>
                    <input
                      value={accountLabel}
                      onChange={(e) => setAccountLabel(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] font-mono text-slate-500">
                  Host aprovado ({environment}): {activeProvider.approvedEnvironments[environment]}
                </p>
                {activeProvider.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {field.label} {field.required ? '*' : '(opcional)'}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        rows={3}
                        required={field.required}
                        placeholder={field.placeholder}
                        value={fieldValues[field.key] || ''}
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                      />
                    ) : (
                      <input
                        type={field.type}
                        required={field.required}
                        autoComplete="off"
                        placeholder={field.placeholder}
                        value={fieldValues[field.key] || ''}
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                      />
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">{field.helpText}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveProvider(null)}
                className="press-scale px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyId === activeProvider.id}
                className="press-scale px-5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50"
              >
                {busyId === activeProvider.id
                  ? 'A cifrar...'
                  : isRotating
                    ? 'Guardar nova versão'
                    : 'Guardar no cofre seguro'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Manual Confirmation */}
      {manualIntent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <div className="w-full max-w-sm max-h-[90dvh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold">Confirmar pagamento manualmente</h3>
              <button
                type="button"
                onClick={() => setManualIntent(null)}
                aria-label="Fechar"
                className="press-scale min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Confirme apenas após verificar o comprovativo real no seu terminal ou aplicação do operador ({formatMoney(manualIntent.amount, manualIntent.currency)}).
              </p>
              <input
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
                placeholder="Código da transação / comprovativo"
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col-reverse sm:flex-row justify-end gap-2 shrink-0">
              <button onClick={() => setManualIntent(null)} className="min-h-[40px] px-3.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                Cancelar
              </button>
              <button
                onClick={() => void handleConfirmManual()}
                className="press-scale min-h-[40px] px-4 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                Confirmar recebimento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Refund */}
      {refundPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <div className="w-full max-w-sm max-h-[90dvh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold">Reembolsar pagamento</h3>
              <button
                type="button"
                onClick={() => setRefundPayment(null)}
                aria-label="Fechar"
                className="press-scale min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Referência {refundPayment.reference} · Saldo disponível: {formatMoney(refundPayment.amount - refundPayment.refundedAmount, refundPayment.currency)}
              </p>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
              />
              <input
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Motivo do reembolso"
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col-reverse sm:flex-row justify-end gap-2 shrink-0">
              <button onClick={() => setRefundPayment(null)} className="min-h-[40px] px-3.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                Cancelar
              </button>
              <button
                onClick={() => void handleRefundSubmit()}
                className="press-scale min-h-[40px] px-4 text-xs font-semibold rounded-lg bg-red-700 text-white"
              >
                Confirmar reembolso
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
