import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, Package, ShoppingCart, Wallet } from 'lucide-react';
import { formatCompactNumber, formatMoney, formatNumber, pluralize, toDateObj, PAYMENT_METHODS } from '../../lib/constants';
import { paymentHubApi, type HubDashboardMetrics } from '../../lib/paymentHubApi';
import type {
  AppView,
  CashSession,
  Expense,
  Organization,
  Product,
  Sale,
} from '../../types/pos';

interface DashboardViewProps {
  org: Organization;
  sales: Sale[];
  products: Product[];
  expenses: Expense[];
  cashSessions: CashSession[];
  offlineCount: number;
  onNavigate: (view: AppView) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  org,
  sales,
  products,
  expenses,
  cashSessions,
  offlineCount,
  onNavigate,
}) => {
  const cur = org.currency || 'MZN';
  const [hubMetrics, setHubMetrics] = useState<HubDashboardMetrics | null>(null);

  useEffect(() => {
    let active = true;
    void paymentHubApi
      .getDashboardMetrics(org.id, cur)
      .then((res) => {
        if (active) setHubMetrics(res.metrics);
      })
      .catch(() => {
        // Silent when backend metrics are unavailable offline
      });
    return () => {
      active = false;
    };
  }, [org.id, cur, sales.length]);

  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfToday.getDate() - 6);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const activeSales = sales.filter((s) => s.status !== 'suspended' && s.status !== 'refunded');
    let todayTotal = 0;
    let weekTotal = 0;
    let monthTotal = 0;
    let grossCost = 0;
    let receivedTotal = 0;

    const dailyMap = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(startOfToday);
      d.setDate(startOfToday.getDate() - i);
      const key = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      dailyMap.set(key, 0);
    }

    const methodMap = new Map<string, number>();
    const prodSalesMap = new Map<string, { name: string; qty: number; rev: number }>();

    for (const s of activeSales) {
      const d = toDateObj(s.createdAt) || new Date();
      if (d >= startOfToday) todayTotal += s.total;
      if (d >= startOfWeek) {
        weekTotal += s.total;
        const key = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (dailyMap.has(key)) dailyMap.set(key, (dailyMap.get(key) || 0) + s.total);
      }
      if (d >= startOfMonth) monthTotal += s.total;
      receivedTotal += s.paidTotal;
      methodMap.set(s.paymentMethod, (methodMap.get(s.paymentMethod) || 0) + s.total);
      for (const item of s.items) {
        grossCost += (item.unitCost || 0) * item.quantity;
        const curr = prodSalesMap.get(item.productId) || { name: item.productName, qty: 0, rev: 0 };
        curr.qty += item.quantity;
        curr.rev += item.lineTotal;
        prodSalesMap.set(item.productId, curr);
      }
    }

    const totalRevenue = activeSales.reduce((acc, s) => acc + s.total, 0);
    const avgTicket = activeSales.length > 0 ? totalRevenue / activeSales.length : 0;
    const paidExpenses = expenses.filter((e) => e.status === 'paid').reduce((acc, e) => acc + e.amount, 0);
    const grossProfitEst = totalRevenue - grossCost;

    const chartData = Array.from(dailyMap.entries()).map(([dia, total]) => ({
      dia,
      total: Number(total.toFixed(2)),
    }));

    const topProducts = Array.from(prodSalesMap.values())
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 5);

    const lowStock = products.filter((p) => p.active && !p.isService && p.stock <= p.minStock);

    const paymentBreakdown = Array.from(methodMap.entries())
      .map(([id, total]) => ({
        id,
        label: PAYMENT_METHODS.find((m) => m.id === id)?.label || id,
        total,
      }))
      .sort((a, b) => b.total - a.total);

    return {
      todayTotal,
      weekTotal,
      monthTotal,
      receivedTotal,
      avgTicket,
      grossProfitEst,
      paidExpenses,
      activeCount: activeSales.length,
      chartData,
      topProducts,
      lowStock,
      paymentBreakdown,
    };
  }, [sales, products, expenses]);

  const openSession = cashSessions.find((c) => c.status === 'open');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Resumo operacional · {org.name}
          </p>
          <h1 className="mt-1 page-title font-bold text-slate-900 dark:text-slate-50">
            Painel principal
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('products')}
            className="press-scale inline-flex items-center gap-2 px-3.5 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Package className="w-3.5 h-3.5" />
            Produtos
          </button>
          <button
            onClick={() => onNavigate('cash')}
            className="press-scale inline-flex items-center gap-2 px-3.5 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5" />
            {openSession ? 'Gerir caixa aberto' : 'Abrir caixa'}
          </button>
          <button
            onClick={() => onNavigate('pos')}
            className="press-scale inline-flex items-center gap-2 px-4 min-h-[40px] py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            Abrir POS
          </button>
        </div>
      </div>

      {offlineCount > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            {offlineCount === 1 ? 'Existe' : 'Existem'} <strong>{pluralize(offlineCount, 'venda guardada', 'vendas guardadas')}</strong> localmente aguardando sincronização.
          </p>
          <button
            onClick={() => onNavigate('sales')}
            className="text-xs font-semibold text-amber-900 dark:text-amber-200 underline"
          >
            Ver vendas
          </button>
        </div>
      )}

      <div className="pos-kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Vendas hoje</p>
          <p className="mt-2 font-mono text-lg xl:text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50 break-words">
            {formatMoney(stats.todayTotal, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500 break-words">Últimos 7 dias: {formatMoney(stats.weekTotal, cur)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Vendas no mês</p>
          <p className="mt-2 font-mono text-lg xl:text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50 break-words">
            {formatMoney(stats.monthTotal, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{pluralize(stats.activeCount, 'transação válida', 'transações válidas')}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ticket médio</p>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {formatMoney(stats.avgTicket, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Recebido: {formatMoney(stats.receivedTotal, cur)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Margem bruta estimada</p>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {formatMoney(stats.grossProfitEst, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Despesas pagas: {formatMoney(stats.paidExpenses, cur)}</p>
        </div>
      </div>

      {hubMetrics && hubMetrics.transactionCount > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Livro de pagamentos (confirmado vs liquidado)
              </h2>
              <p className="text-xs text-slate-500">
                M-Pesa, e-Mola, mKesh e bancos são separados do dinheiro físico em gaveta.
              </p>
            </div>
            <button
              onClick={() => onNavigate('integrations')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Abrir Hub de Pagamentos
            </button>
          </div>
          <div className="pos-kpi-grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 border-t border-slate-200 dark:border-slate-800">
            <div className="p-4">
              <p className="text-[11px] text-slate-500">Dinheiro em gaveta</p>
              <p className="mt-1 font-mono text-xs xl:text-sm font-semibold tabular-nums break-words">{formatMoney(hubMetrics.totalPhysicalCashConfirmed, cur)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] text-slate-500">Digital / Banco conf.</p>
              <p className="mt-1 font-mono text-xs xl:text-sm font-semibold tabular-nums break-words">{formatMoney(hubMetrics.totalDigitalAndBankConfirmed, cur)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] text-slate-500">Pendente</p>
              <p className="mt-1 font-mono text-xs xl:text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-400 break-words">{formatMoney(hubMetrics.totalPendingAmount, cur)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] text-slate-500">Liquidado</p>
              <p className="mt-1 font-mono text-xs xl:text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 break-words">{formatMoney(hubMetrics.totalSettledAmount, cur)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] text-slate-500">Reembolsos</p>
              <p className="mt-1 font-mono text-xs xl:text-sm font-semibold tabular-nums break-words">{formatMoney(hubMetrics.totalRefundedAmount, cur)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] text-slate-500">Comissões</p>
              <p className="mt-1 font-mono text-xs xl:text-sm font-semibold tabular-nums break-words">{formatMoney(hubMetrics.totalFeesAmount, cur)}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
        <div className="min-w-0 lg:col-span-7 xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Vendas dos últimos 7 dias
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dados reais registados na base de dados da organização
              </p>
            </div>
            <button
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 min-h-[36px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
            >
              Ver relatórios
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {stats.activeCount === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center px-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Ainda não existem vendas registadas
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Assim que concluir a primeira venda no terminal POS, este gráfico será atualizado com valores reais.
              </p>
              <button
                onClick={() => onNavigate('pos')}
                className="mt-4 px-4 min-h-[40px] py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                Registar primeira venda
              </button>
            </div>
          ) : (
            <div className="h-64 min-h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.chartData} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} />
                  <XAxis dataKey="dia" axisLine={false} tickLine={false} interval="preserveStartEnd" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} stroke="#64748b" width={64} tickFormatter={(v) => formatCompactNumber(Number(v))} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                    formatter={(value: unknown) => [formatMoney(Number(value), cur), 'Total']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #1e293b',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="total" fill="#047857" className="dark:fill-emerald-400" radius={[6, 6, 0, 0]} maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="min-w-0 lg:col-span-5 xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Métodos de pagamento
            </h2>
            {stats.paymentBreakdown.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">Sem pagamentos registados neste período.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {stats.paymentBreakdown.map((m) => (
                  <div key={m.id} className="py-2 flex items-center justify-between text-sm">
                    <span className="text-slate-700 dark:text-slate-300">{m.label}</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatMoney(m.total, cur)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Alertas de stock baixo
              </h2>
              <button
                onClick={() => onNavigate('stock')}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Ver stock
              </button>
            </div>
            {stats.lowStock.length === 0 ? (
              <p className="mt-2.5 text-xs text-slate-500">
                {products.length === 0
                  ? 'Adicione produtos para acompanhar o stock mínimo.'
                  : 'Nenhum produto abaixo do stock mínimo.'}
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-slate-100 dark:divide-slate-800">
                {stats.lowStock.slice(0, 5).map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <span title={p.name} className="text-slate-700 dark:text-slate-300 truncate">{p.name}</span>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
                      {formatNumber(p.stock)} / {formatNumber(p.minStock)} {p.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Produtos mais vendidos
        </h2>
        {stats.topProducts.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Sem histórico de vendas ainda. O ranking é calculado a partir das vendas concluídas.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto scrollbar-subtle">
            <table className="w-full min-w-[360px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">Produto</th>
                  <th className="py-2 px-3 font-medium text-right whitespace-nowrap">Qtd vendida</th>
                  <th className="py-2 pl-3 font-medium text-right whitespace-nowrap">Receita</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.topProducts.map((p) => (
                  <tr key={p.name} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 text-slate-800 dark:text-slate-200 max-w-[300px] break-words">{p.name}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">{formatNumber(p.qty)}</td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMoney(p.rev, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
