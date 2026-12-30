import React, { useMemo, useState } from 'react';
import { Download, Printer, RotateCcw, Search, X } from 'lucide-react';
import { downloadCsv, formatDateTime, formatMoney, PAYMENT_METHODS, pluralize } from '../../lib/constants';
import { TablePagination } from '../TablePagination';
import { updateSaleStatus } from '../../lib/posService';
import type { Organization, Product, Sale } from '../../types/pos';
import type { OfflineSaleEntry } from '../../lib/offlineDb';

interface SalesViewProps {
  org: Organization;
  sales: Sale[];
  products: Product[];
  offlineSales: OfflineSaleEntry[];
  actor: { uid: string; name: string };
  onRefresh: () => Promise<void>;
  onSyncOffline: () => Promise<void>;
}

const STATUS_LABELS: Record<Sale['status'], string> = {
  completed: 'Concluída',
  suspended: 'Suspensa',
  partial: 'Parcial',
  credit: 'A crédito',
  refunded: 'Devolvida',
};

export const SalesView: React.FC<SalesViewProps> = ({
  org,
  sales,
  products,
  offlineSales,
  actor,
  onRefresh,
  onSyncOffline,
}) => {
  const cur = org.currency || 'MZN';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.receiptNumber.toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        (s.cashierName || '').toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter]);

  const handleRefund = async (sale: Sale) => {
    setBusy(true);
    try {
      await updateSaleStatus(
        org.id,
        sale,
        {
          status: 'refunded',
          paymentStatus: 'refunded',
          paidTotal: sale.paidTotal,
          balanceDue: 0,
          notes: `${sale.notes ? sale.notes + ' · ' : ''}Devolução registada por ${actor.name}`,
        },
        actor,
        products,
      );
      setSelectedSale(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      `vendas-${org.name.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Recibo', 'Data', 'Cliente', 'Operador', 'Método', 'Estado', 'Total', 'Pago', 'Em dívida'],
      filtered.map((s) => [
        s.receiptNumber,
        formatDateTime(s.createdAt),
        s.customerName || 'Consumidor Final',
        s.cashierName || '',
        PAYMENT_METHODS.find((m) => m.id === s.paymentMethod)?.label || s.paymentMethod,
        STATUS_LABELS[s.status],
        s.total.toFixed(2),
        s.paidTotal.toFixed(2),
        s.balanceDue.toFixed(2),
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Histórico comercial · {pluralize(sales.length, 'registo', 'registos')}</p>
          <h1 className="mt-1 page-title font-bold">Vendas</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {offlineSales.length > 0 && (
            <button
              onClick={() => void onSyncOffline()}
              className="press-scale px-3.5 min-h-[40px] py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 whitespace-nowrap"
            >
              Sincronizar ({offlineSales.length})
            </button>
          )}
          <button
            onClick={handleExport}
            className="press-scale inline-flex items-center gap-2 px-3.5 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      {offlineSales.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1.5">
          <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
            Fila offline local ({offlineSales.length} operações pendentes)
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300">
            Cada venda possui um identificador único (idempotente) para evitar duplicações ao sincronizar.
          </p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Procurar por recibo, cliente ou operador..."
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm"
        >
          <option value="all">Todos os estados</option>
          <option value="completed">Concluídas</option>
          <option value="partial">Parciais</option>
          <option value="credit">A crédito</option>
          <option value="suspended">Suspensas</option>
          <option value="refunded">Devolvidas</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhuma venda encontrada para os filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-subtle">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-3 px-4 font-medium">Recibo</th>
                  <th className="py-3 px-4 font-medium">Data</th>
                  <th className="py-3 px-4 font-medium">Cliente</th>
                  <th className="py-3 px-4 font-medium">Método</th>
                  <th className="py-3 px-4 font-medium">Estado</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.slice((Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) - 1) * pageSize, Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) * pageSize).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs font-medium max-w-[180px] break-all">{s.receiptNumber}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(s.createdAt)}</td>
                    <td className="py-3 px-4 text-slate-800 dark:text-slate-200 max-w-[220px] break-words">{s.customerName || 'Consumidor Final'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {PAYMENT_METHODS.find((m) => m.id === s.paymentMethod)?.label || s.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">{STATUS_LABELS[s.status]}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {formatMoney(s.total, cur)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => setSelectedSale(s)}
                        className="text-xs font-medium text-slate-700 dark:text-slate-300 underline hover:text-slate-900 dark:hover:text-slate-50"
                      >
                        Ver recibo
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

      {selectedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <div className="w-full max-w-md max-h-[90dvh] sm:max-h-[85vh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 title={selectedSale.receiptNumber} className="font-mono text-base font-bold truncate">{selectedSale.receiptNumber}</h3>
                <p title={`${formatDateTime(selectedSale.createdAt)} · ${org.name}`} className="text-xs text-slate-500 truncate">{formatDateTime(selectedSale.createdAt)} · {org.name}</p>
              </div>
              <button
                onClick={() => setSelectedSale(null)}
                aria-label="Fechar recibo"
                className="no-print press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto scroll-contain p-5 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                <p>Cliente: {selectedSale.customerName || 'Consumidor Final'}</p>
                <p>Operador: {selectedSale.cashierName || '—'}</p>
                <p>Estado: {STATUS_LABELS[selectedSale.status]}</p>
              </div>
              <div className="border-y border-slate-200 dark:border-slate-800 py-3 divide-y divide-slate-100 dark:divide-slate-800">
                {selectedSale.items.map((it, idx) => (
                  <div key={idx} className="py-1.5 flex justify-between gap-3 text-xs">
                    <span className="min-w-0 break-words">{it.quantity} × {it.productName}</span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">{formatMoney(it.lineTotal, cur)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between font-bold">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">{formatMoney(selectedSale.total, cur)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Pago</span>
                  <span className="font-mono tabular-nums">{formatMoney(selectedSale.paidTotal, cur)}</span>
                </div>
                {selectedSale.balanceDue > 0 && (
                  <div className="flex justify-between text-xs text-amber-700 dark:text-amber-400">
                    <span>Em dívida</span>
                    <span className="font-mono tabular-nums">{formatMoney(selectedSale.balanceDue, cur)}</span>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Comprovativo comercial interno. Não constitui documento fiscal certificado pela AT.
              </p>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col sm:flex-row gap-2 no-print shrink-0">
              <button
                onClick={() => window.print()}
                className="press-scale flex-1 inline-flex items-center justify-center gap-2 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>
              {selectedSale.status !== 'refunded' && selectedSale.status !== 'suspended' && (
                <button
                  onClick={() => void handleRefund(selectedSale)}
                  disabled={busy}
                  className="press-scale flex-1 inline-flex items-center justify-center gap-2 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Devolver stock
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
