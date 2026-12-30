import React, { useMemo, useState } from 'react';
import { Plus, Search, Upload, Users, X } from 'lucide-react';
import { FIELD_LIMITS, formatMoney, formatNumber, pluralize } from '../../lib/constants';
import { TablePagination } from '../TablePagination';
import {
  clearGoogleContactsToken,
  connectGoogleContacts,
  getGoogleContactsToken,
} from '../../lib/firebase';
import {
  createGoogleContact,
  GoogleContactsAuthError,
} from '../../lib/googleContactsApi';
import { saveCustomer } from '../../lib/posService';
import type { Customer, Organization } from '../../types/pos';
import {
  ConfirmGoogleActionModal,
  GoogleContactsPanel,
  type GoogleActionConfirmation,
} from './GoogleContactsPanel';

interface CustomersViewProps {
  org: Organization;
  customers: Customer[];
  onRefresh: () => Promise<void>;
}

const TIER_LABEL: Record<Customer['tier'], string> = {
  bronze: 'Bronze',
  silver: 'Prata',
  gold: 'Ouro',
  vip: 'VIP',
};

export const CustomersView: React.FC<CustomersViewProps> = ({ org, customers, onRefresh }) => {
  const cur = org.currency || 'MZN';
  const [tab, setTab] = useState<'pos' | 'google'>('pos');
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nuit, setNuit] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<GoogleActionConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [googleRefreshSignal, setGoogleRefreshSignal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.nuit || '').toLowerCase().includes(q),
    );
  }, [customers, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await saveCustomer(org.id, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        nuit: nuit.trim(),
        points: 0,
        tier: 'bronze',
        creditBalance: 0,
        totalSpent: 0,
        consentMarketing: consent,
      });
      setName('');
      setPhone('');
      setNuit('');
      setEmail('');
      setConsent(false);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleExportCustomerToGoogle = async (customer: Customer) => {
    setNotice(null);
    let activeToken = getGoogleContactsToken();
    if (!activeToken) {
      try {
        const res = await connectGoogleContacts();
        activeToken = res.accessToken;
      } catch {
        setNotice({
          kind: 'error',
          text: 'Conecte primeiro a sua conta Google para guardar clientes no Google Contactos.',
        });
        return;
      }
    }

    const details: { label: string; value: string }[] = [{ label: 'Cliente', value: customer.name }];
    if (customer.phone) details.push({ label: 'Telefone', value: customer.phone });
    if (customer.email) details.push({ label: 'Email', value: customer.email });
    if (customer.nuit) details.push({ label: 'NUIT', value: customer.nuit });

    const tokenToUse = activeToken;
    setPendingAction({
      kind: 'export',
      title: 'Exportar cliente para Google Contactos?',
      description: `Será criado um novo contacto para "${customer.name}" na sua conta Google.`,
      confirmLabel: 'Exportar para Google',
      details,
      onConfirm: async () => {
        try {
          await createGoogleContact(tokenToUse, {
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
            address: customer.address,
            notes: [
              customer.nuit ? `NUIT: ${customer.nuit}` : '',
              `Cliente POS · ${org.name}`,
            ]
              .filter(Boolean)
              .join(' · '),
          });
          setGoogleRefreshSignal((n) => n + 1);
          setNotice({
            kind: 'success',
            text: `"${customer.name}" foi guardado no Google Contactos.`,
          });
        } catch (err) {
          if (err instanceof GoogleContactsAuthError) {
            clearGoogleContactsToken();
            setNotice({ kind: 'error', text: err.message });
            return;
          }
          setNotice({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Erro ao exportar cliente para o Google.',
          });
        }
      },
    });
  };

  const runPendingAction = async () => {
    if (!pendingAction) return;
    setConfirmBusy(true);
    try {
      await pendingAction.onConfirm();
    } finally {
      setConfirmBusy(false);
      setPendingAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Cadastro, histórico, dívidas e fidelização · {pluralize(customers.length, 'cliente', 'clientes')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
            Clientes e fidelização
          </h1>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1 gap-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'pos'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Clientes do POS
          </button>
          <button
            type="button"
            onClick={() => setTab('google')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'google'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Google Contactos
          </button>
        </div>
      </div>

      {notice && tab === 'pos' && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 ${
            notice.kind === 'success'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 opacity-70 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tab === 'google' ? (
        <GoogleContactsPanel
          org={org}
          customers={customers}
          onRefreshCustomers={onRefresh}
          onRequestConfirmation={setPendingAction}
          refreshSignal={googleRefreshSignal}
        />
      ) : (
        <>
          <form
            onSubmit={(e) => void handleAdd(e)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold">Registar cliente</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                required
                maxLength={FIELD_LIMITS.name}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome completo"
                className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
              />
              <input
                maxLength={FIELD_LIMITS.phone}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Telefone"
                className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
              />
              <input
                maxLength={FIELD_LIMITS.nuit}
                value={nuit}
                onChange={(e) => setNuit(e.target.value)}
                placeholder="NUIT (opcional)"
                className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm font-mono"
              />
              <input
                type="email"
                maxLength={FIELD_LIMITS.email}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (opcional)"
                className="min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="rounded"
                />
                Consentimento registado para comunicações promocionais
              </label>
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="press-scale min-h-[40px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar cliente
              </button>
            </div>
          </form>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar cliente por nome, telefone ou NUIT..."
              className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Sem clientes registados.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                      <th className="py-3 px-4 font-medium">Cliente</th>
                      <th className="py-3 px-4 font-medium">Contacto / NUIT</th>
                      <th className="py-3 px-4 font-medium">Nível</th>
                      <th className="py-3 px-4 font-medium text-right">Pontos</th>
                      <th className="py-3 px-4 font-medium text-right">Dívida</th>
                      <th className="py-3 px-4 font-medium text-right">Total gasto</th>
                      <th className="py-3 px-4 font-medium text-right">Google</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filtered.slice((Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) - 1) * pageSize, Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) * pageSize).map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 max-w-[240px] break-words">
                          {c.name}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-[200px] break-words">
                          {[c.phone, c.nuit].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">{TIER_LABEL[c.tier]}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{formatNumber(c.points, 0)}</td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                            c.creditBalance > 0
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : ''
                          }`}
                        >
                          {formatMoney(c.creditBalance, cur)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          {formatMoney(c.totalSpent, cur)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleExportCustomerToGoogle(c)}
                            title={`Guardar ${c.name} no Google Contactos`}
                            className="press-scale min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <Upload className="w-3 h-3" />
                            Guardar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <TablePagination
                  totalItems={filtered.length}
                  pageSize={pageSize}
                  currentPage={page}
                  onPageChange={setPage}
                />
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmGoogleActionModal
        action={pendingAction}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingAction(null);
        }}
        onConfirm={() => void runPendingAction()}
      />
    </div>
  );
};
