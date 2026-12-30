import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Download, Plus } from 'lucide-react';
import { downloadCsv, formatCompactNumber, formatMoney, toDateObj } from '../../lib/constants';
import { saveExpense } from '../../lib/posService';
import type { Expense, Organization, Sale } from '../../types/pos';

interface FinanceReportsViewProps {
  mode: 'finance' | 'reports';
  org: Organization;
  branchId?: string;
  sales: Sale[];
  expenses: Expense[];
  actorUid: string;
  onRefresh: () => Promise<void>;
}

export const FinanceReportsView: React.FC<FinanceReportsViewProps> = ({
  mode,
  org,
  branchId,
  sales,
  expenses,
  actorUid,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [category, setCategory] = useState('Renda');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'paid' | 'pending'>('paid');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);

  const filteredSales = useMemo(() => {
    const active = sales.filter((s) => s.status !== 'suspended' && s.status !== 'refunded');
    if (period === 'all') return active;
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === '7d') start.setDate(start.getDate() - 6);
    if (period === '30d') start.setDate(start.getDate() - 29);
    return active.filter((s) => {
      const d = toDateObj(s.createdAt);
      return !d || d >= start;
    });
  }, [sales, period]);

  const metrics = useMemo(() => {
    const sold = filteredSales.reduce((a, s) => a + s.total, 0);
    const received = filteredSales.reduce((a, s) => a + s.paidTotal, 0);
    const receivable = filteredSales.reduce((a, s) => a + s.balanceDue, 0);
    const cmv = filteredSales.reduce(
      (a, s) => a + s.items.reduce((ia, it) => ia + (it.unitCost || 0) * it.quantity, 0),
      0,
    );
    const grossProfit = sold - cmv;
    const paidExp = expenses.filter((e) => e.status === 'paid').reduce((a, e) => a + e.amount, 0);
    const pendingExp = expenses.filter((e) => e.status === 'pending').reduce((a, e) => a + e.amount, 0);
    const operatingEst = grossProfit - paidExp;

    const byCashier = new Map<string, number>();
    for (const s of filteredSales) {
      const key = s.cashierName || 'Operador';
      byCashier.set(key, (byCashier.get(key) || 0) + s.total);
    }

    return {
      sold,
      received,
      receivable,
      cmv,
      grossProfit,
      paidExp,
      pendingExp,
      operatingEst,
      cashierData: Array.from(byCashier.entries()).map(([name, total]) => ({
        name,
        total: Number(total.toFixed(2)),
      })),
    };
  }, [filteredSales, expenses]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!desc.trim() || !Number(amount)) return;
    setBusy(true);
    try {
      await saveExpense(
        org.id,
        {
          category,
          description: desc.trim(),
          amount: Number(amount),
          status,
          dueDate,
          branchId,
        },
        actorUid,
      );
      setDesc('');
      setAmount('');
      setDueDate('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleMarkPaid = async (exp: Expense) => {
    setBusy(true);
    try {
      await saveExpense(org.id, { ...exp, status: 'paid' }, actorUid, exp);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Separação clara entre vendido, recebido, pendente, custo e resultado operacional estimado
          </p>
          <h1 className="mt-1 page-title font-bold">
            {mode === 'finance' ? 'Financeiro e despesas' : 'Relatórios gerenciais'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs">
            {([['today', 'Hoje'], ['7d', '7 dias'], ['30d', '30 dias'], ['all', 'Tudo']] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setPeriod(id)}
                className={`px-2.5 min-h-[36px] py-1 rounded-md font-medium whitespace-nowrap ${
                  period === id ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() =>
              downloadCsv(
                'relatorio-financeiro.csv',
                ['Indicador', 'Valor'],
                [
                  ['Total vendido', metrics.sold.toFixed(2)],
                  ['Total recebido', metrics.received.toFixed(2)],
                  ['Contas a receber', metrics.receivable.toFixed(2)],
                  ['Custo mercadorias (CMV)', metrics.cmv.toFixed(2)],
                  ['Lucro bruto estimado', metrics.grossProfit.toFixed(2)],
                  ['Despesas pagas', metrics.paidExp.toFixed(2)],
                  ['Contas a pagar', metrics.pendingExp.toFixed(2)],
                  ['Resultado operacional estimado', metrics.operatingEst.toFixed(2)],
                ],
              )
            }
            className="press-scale inline-flex items-center gap-1.5 px-3 min-h-[38px] py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      <div className="pos-kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-slate-500">Valor vendido</p>
          <p className="mt-1.5 font-mono text-base xl:text-lg font-semibold tabular-nums break-words">{formatMoney(metrics.sold, cur)}</p>
          <p className="mt-1 text-xs text-slate-500 break-words">Recebido: {formatMoney(metrics.received, cur)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Contas a receber</p>
          <p className="mt-1.5 font-mono text-base xl:text-lg font-semibold tabular-nums break-words">{formatMoney(metrics.receivable, cur)}</p>
          <p className="mt-1 text-xs text-slate-500 break-words">A pagar: {formatMoney(metrics.pendingExp, cur)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Lucro bruto estimado</p>
          <p className="mt-1.5 font-mono text-base xl:text-lg font-semibold tabular-nums break-words">{formatMoney(metrics.grossProfit, cur)}</p>
          <p className="mt-1 text-xs text-slate-500 break-words">CMV: {formatMoney(metrics.cmv, cur)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Resultado operacional est.</p>
          <p className="mt-1.5 font-mono text-base xl:text-lg font-semibold tabular-nums break-words">{formatMoney(metrics.operatingEst, cur)}</p>
          <p className="mt-1 text-xs text-slate-500 break-words">Despesas pagas: {formatMoney(metrics.paidExp, cur)}</p>
        </div>
      </div>

      {mode === 'reports' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold mb-4">Desempenho por operador</h2>
          {metrics.cashierData.length === 0 ? (
            <p className="text-xs text-slate-500">Sem vendas no período selecionado.</p>
          ) : (
            <div className="h-64 min-h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.cashierData} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" interval="preserveStartEnd" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#64748b" width={64} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                    formatter={(val: unknown) => [formatMoney(Number(val), cur), 'Vendas']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #1e293b',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="total" fill="#0f172a" className="dark:fill-emerald-400" radius={[4, 4, 0, 0]} maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {mode === 'finance' && (
        <>
          <form onSubmit={(e) => void handleAddExpense(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold">Lançar despesa ou conta a pagar</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
                <option>Renda</option>
                <option>Energia e Água</option>
                <option>Salários</option>
                <option>Transporte</option>
                <option>Comunicação</option>
                <option>Manutenção</option>
                <option>Impostos</option>
                <option>Outros</option>
              </select>
              <input required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descrição" className="min-w-0 h-10 sm:col-span-2 xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
              <input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Valor (${cur})`} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums" />
              <select value={status} onChange={(e) => setStatus(e.target.value as 'paid' | 'pending')} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
                <option value="paid">Paga</option>
                <option value="pending">A pagar</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
              <button type="submit" disabled={busy} className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
                <Plus className="w-3.5 h-3.5" />
                Registar despesa
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {expenses.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Nenhuma despesa registada.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                      <th className="py-2.5 px-4 font-medium">Categoria</th>
                      <th className="py-2.5 px-4 font-medium">Descrição</th>
                      <th className="py-2.5 px-4 font-medium">Estado</th>
                      <th className="py-2.5 px-4 font-medium text-right">Valor</th>
                      <th className="py-2.5 px-4 font-medium text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {expenses.map((exp) => (
                      <tr key={exp.id}>
                        <td className="py-2.5 px-4 text-slate-500">{exp.category}</td>
                        <td className="py-2.5 px-4 font-medium">{exp.description}</td>
                        <td className="py-2.5 px-4">{exp.status === 'paid' ? 'Paga' : 'Pendente'}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{formatMoney(exp.amount, cur)}</td>
                        <td className="py-2.5 px-4 text-right">
                          {exp.status === 'pending' && (
                            <button onClick={() => void handleMarkPaid(exp)} className="underline text-emerald-700 dark:text-emerald-400 font-medium">
                              Marcar paga
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
