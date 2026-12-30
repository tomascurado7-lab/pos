import React, { useState } from 'react';
import { Moon, Plus, Sun, Trash2 } from 'lucide-react';
import {
  ALL_MODULES,
  FIELD_LIMITS,
  formatDateTime,
  PAYMENT_METHODS,
  pluralize,
  ROLE_LABELS,
  SECTORS,
} from '../../lib/constants';
import { TablePagination } from '../TablePagination';
import {
  createBranch,
  removeMember,
  saveDevice,
  saveMember,
  savePaymentConfig,
  updateOrganizationSettings,
} from '../../lib/posService';
import type {
  AuditLog,
  Branch,
  Device,
  DeviceStatus,
  DeviceType,
  Member,
  Organization,
  PaymentConfig,
  UserRole,
} from '../../types/pos';

// ---- Team View ----
export const TeamView: React.FC<{
  org: Organization;
  members: Member[];
  branches: Branch[];
  onRefresh: () => Promise<void>;
}> = ({ org, members, branches, onRefresh }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await saveMember(org.id, {
        displayName: name.trim(),
        email: email.trim(),
        role,
        branchId,
        active: true,
      });
      setName('');
      setEmail('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Perfis e permissões granulares · {pluralize(members.length, 'utilizador', 'utilizadores')}</p>
        <h1 className="mt-1 page-title font-bold">Equipa e permissões</h1>
      </div>

      <form onSubmit={(e) => void handleAdd(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold">Registar funcionário</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <input required maxLength={FIELD_LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <input type="email" maxLength={FIELD_LIMITS.email} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Google" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
            {(Object.entries(ROLE_LABELS) as [UserRole, string][]).filter(([k]) => k !== 'owner').map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
            <option value="">Todas as filiais</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <button type="submit" disabled={busy} className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
          <Plus className="w-3.5 h-3.5" />
          Adicionar funcionário
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto scrollbar-subtle">
          <table className="w-full min-w-[600px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                <th className="py-3 px-4 font-medium">Nome</th>
                <th className="py-3 px-4 font-medium">Email</th>
                <th className="py-3 px-4 font-medium">Perfil</th>
                <th className="py-3 px-4 font-medium">Estado</th>
                <th className="py-3 px-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 px-4 font-medium max-w-[200px] break-words">{m.displayName}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-[240px] [overflow-wrap:anywhere]">{m.email || '—'}</td>
                  <td className="py-3 px-4">{ROLE_LABELS[m.role]}</td>
                  <td className="py-3 px-4">{m.active ? 'Ativo' : 'Suspenso'}</td>
                  <td className="py-3 px-4 text-right space-x-3">
                    {m.role !== 'owner' && (
                      <>
                        <button
                          onClick={() => void saveMember(org.id, { ...m, active: !m.active }, m).then(onRefresh)}
                          className="underline text-slate-600 dark:text-slate-400"
                        >
                          {m.active ? 'Suspender' : 'Reativar'}
                        </button>
                        <button
                          onClick={() => void removeMember(org.id, m.id).then(onRefresh)}
                          className="press-scale p-1.5 text-red-600 hover:text-red-700"
                          title="Remover funcionário"
                          aria-label={`Remover ${m.displayName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ---- Branches View ----
export const BranchesView: React.FC<{
  org: Organization;
  branches: Branch[];
  onRefresh: () => Promise<void>;
}> = ({ org, branches, onRefresh }) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [warehouseName, setWarehouseName] = useState('Armazém local');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await createBranch(org.id, {
        name: name.trim(),
        code: code.trim() || `FIL-0${branches.length + 1}`,
        address: address.trim(),
        warehouseName: warehouseName.trim(),
        active: true,
      });
      setName('');
      setCode('');
      setAddress('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Unidades físicas e armazéns · {pluralize(branches.length, 'filial', 'filiais')}</p>
        <h1 className="mt-1 page-title font-bold">Filiais e armazéns</h1>
      </div>

      <form onSubmit={(e) => void handleAdd(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <input required maxLength={FIELD_LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da filial" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
        <input maxLength={FIELD_LIMITS.shortCode} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código (ex: FIL-02)" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono" />
        <input maxLength={FIELD_LIMITS.address} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Endereço / Cidade" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
        <button type="submit" disabled={busy} className="press-scale inline-flex items-center justify-center gap-1.5 px-4 h-10 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap">
          <Plus className="w-3.5 h-3.5" />
          Criar filial
        </button>
        <input maxLength={FIELD_LIMITS.name} value={warehouseName} onChange={(e) => setWarehouseName(e.target.value)} placeholder="Armazém associado" className="min-w-0 h-10 sm:col-span-2 xl:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {branches.map((b) => (
          <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p className="font-mono text-xs text-slate-500">{b.code} · {b.active ? 'Ativa' : 'Inativa'}</p>
            <h3 className="mt-1 text-base font-semibold">{b.name}</h3>
            <p className="mt-1.5 text-xs text-slate-500">{b.address || 'Sem endereço'}</p>
            <p className="mt-1 text-xs text-slate-500">Armazém: {b.warehouseName || 'Principal'}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---- Devices View ----
const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  thermal_printer: 'Impressora térmica (58/80mm)',
  a4_printer: 'Impressora A4',
  bluetooth_scanner: 'Leitor Bluetooth',
  usb_scanner: 'Leitor USB',
  cash_drawer: 'Gaveta de dinheiro',
  scale: 'Balança',
  payment_terminal: 'Terminal TPA',
};

const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  unconfigured: 'Não configurado',
  connected: 'Ligado',
  disconnected: 'Desligado',
  error: 'Erro',
  incompatible: 'Incompatível',
};

export const DevicesView: React.FC<{
  org: Organization;
  devices: Device[];
  onRefresh: () => Promise<void>;
}> = ({ org, devices, onRefresh }) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<DeviceType>('thermal_printer');
  const [connection, setConnection] = useState('USB / Rede');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await saveDevice(org.id, {
        name: name.trim(),
        type,
        connection: connection.trim(),
        status: 'unconfigured',
        notes: 'Aguardando teste físico neste terminal.',
      });
      setName('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Configuração real sem promessas de compatibilidade não testada</p>
        <h1 className="mt-1 page-title font-bold">Impressoras e equipamentos</h1>
      </div>

      <form onSubmit={(e) => void handleAdd(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <input required maxLength={FIELD_LIMITS.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do equipamento" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
        <select value={type} onChange={(e) => setType(e.target.value as DeviceType)} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
          {Object.entries(DEVICE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input maxLength={FIELD_LIMITS.shortCode} value={connection} onChange={(e) => setConnection(e.target.value)} placeholder="Ligação (USB, Bluetooth, LAN)" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
        <button type="submit" disabled={busy} className="press-scale h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap">
          Registar equipamento
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {devices.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhum equipamento registado. A impressão via navegador e os leitores USB em modo teclado funcionam diretamente no POS.
          </div>
        ) : (
          devices.map((d) => (
            <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold break-words">{d.name}</p>
                <p className="text-xs text-slate-500 break-words">{[DEVICE_TYPE_LABELS[d.type], d.connection].filter(Boolean).join(' · ')}</p>
              </div>
              <select
                value={d.status}
                onChange={(e) => void saveDevice(org.id, { ...d, status: e.target.value as DeviceStatus }, d).then(onRefresh)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                {Object.entries(DEVICE_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ---- Payment Integrations View ----
export const IntegrationsView: React.FC<{
  org: Organization;
  configs: PaymentConfig[];
  onRefresh: () => Promise<void>;
}> = ({ org, configs, onRefresh }) => {
  const [busyId, setBusyId] = useState('');

  const handleToggle = async (methodId: (typeof PAYMENT_METHODS)[number]['id']) => {
    const meta = PAYMENT_METHODS.find((m) => m.id === methodId)!;
    const current = configs.find((c) => c.provider === methodId);
    setBusyId(methodId);
    try {
      await savePaymentConfig(org.id, {
        provider: methodId,
        enabled: current ? !current.enabled : true,
        environment: current?.environment || 'sandbox',
        status: meta.requiresExternalConfirmation ? 'pending_credentials' : 'ready',
        merchantRef: current?.merchantRef || '',
      });
      await onRefresh();
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Adaptadores de pagamento sem credenciais secretas no frontend</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">Integrações e pagamentos</h1>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {PAYMENT_METHODS.map((m) => {
          const cfg = configs.find((c) => c.provider === m.id);
          const status = cfg?.status ?? m.defaultStatus;
          const enabled = cfg ? cfg.enabled : !m.requiresExternalConfirmation;
          return (
            <div key={m.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">{m.label}</p>
                <p className="mt-0.5 text-xs text-slate-500">{m.note}</p>
                <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Estado:{' '}
                  <span className={status === 'ready' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                    {status === 'ready' ? 'Operacional' : status === 'pending_credentials' ? 'Por configurar (credenciais no servidor)' : 'Desativado'}
                  </span>
                </p>
              </div>
              <button
                disabled={busyId === m.id}
                onClick={() => void handleToggle(m.id)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {enabled ? 'Desativar' : 'Ativar adaptador'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ---- Settings & Audit View ----
export const SettingsView: React.FC<{
  org: Organization;
  auditLogs: AuditLog[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRefresh: () => Promise<void>;
}> = ({ org, auditLogs, theme, onToggleTheme, onRefresh }) => {
  const [name, setName] = useState(org.name);
  const [sector, setSector] = useState(org.sector);
  const [currency, setCurrency] = useState(org.currency);
  const [maxDiscount, setMaxDiscount] = useState(String(org.maxCashierDiscountPct ?? 10));
  const [allowNeg, setAllowNeg] = useState(Boolean(org.allowNegativeStock));
  const [modules, setModules] = useState<string[]>(org.enabledModules);
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const auditPageSize = 50;

  const toggleMod = (id: string) => {
    setModules((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateOrganizationSettings(org.id, org, {
        name: name.trim(),
        sector,
        currency,
        maxCashierDiscountPct: Number(maxDiscount) || 0,
        allowNegativeStock: allowNeg,
        enabledModules: modules,
      });
      setSavedMsg('Definições guardadas.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Plano atual: {org.planCode.toUpperCase()} · {org.subscriptionStatus}</p>
          <h1 className="mt-1 page-title font-bold">Configurações e auditoria</h1>
        </div>
        <button
          onClick={onToggleTheme}
          className="press-scale inline-flex items-center gap-2 px-3.5 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap self-start sm:self-auto"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 text-xs text-emerald-900 dark:text-emerald-200">
          {savedMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="sm:col-span-2 min-w-0">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Nome do estabelecimento</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Setor comercial</label>
            <select value={sector} onChange={(e) => setSector(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Moeda</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              <option value="MZN">MZN</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="ZAR">ZAR</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Desconto máximo do caixa (%)</label>
            <input type="number" min="0" max="100" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums" />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 self-end pb-2.5">
            <input type="checkbox" checked={allowNeg} onChange={(e) => setAllowNeg(e.target.checked)} className="rounded" />
            Permitir venda sem stock disponível
          </label>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold mb-2">Módulos ativos (desativar nunca apaga dados históricos)</p>
          <div className="flex flex-wrap gap-2">
            {ALL_MODULES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleMod(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  modules.includes(m.id)
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <button type="submit" disabled={busy} className="px-5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
          {busy ? 'A guardar...' : 'Guardar definições'}
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Registo de auditoria ({auditLogs.length})</h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">Sem eventos registados.</p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {auditLogs.slice((Math.min(auditPage, Math.max(1, Math.ceil(auditLogs.length / auditPageSize))) - 1) * auditPageSize, Math.min(auditPage, Math.max(1, Math.ceil(auditLogs.length / auditPageSize))) * auditPageSize).map((l) => (
                <div key={l.id} className="px-5 py-2.5 flex flex-wrap justify-between gap-2 text-xs">
                  <span className="text-slate-800 dark:text-slate-200 min-w-0 [overflow-wrap:anywhere]">{l.summary}</span>
                  <span className="text-slate-500 [overflow-wrap:anywhere]">{l.actorName || 'Sistema'} · {formatDateTime(l.createdAt)}</span>
                </div>
              ))}
            </div>
            <TablePagination
              totalItems={auditLogs.length}
              pageSize={auditPageSize}
              currentPage={auditPage}
              onPageChange={setAuditPage}
            />
          </>
        )}
      </div>
    </div>
  );
};
