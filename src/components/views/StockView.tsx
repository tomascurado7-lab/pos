import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { downloadCsv, formatDateTime, formatMoney, formatNumber, pluralize } from '../../lib/constants';
import { TablePagination } from '../TablePagination';
import { recordStockAdjustment } from '../../lib/posService';
import type { Organization, Product, StockMovement, StockMovementType } from '../../types/pos';

interface StockViewProps {
  org: Organization;
  branchId?: string;
  products: Product[];
  movements: StockMovement[];
  actor: { uid: string; name: string };
  onRefresh: () => Promise<void>;
}

const MOV_LABELS: Record<StockMovementType, string> = {
  in: 'Entrada',
  sale: 'Venda',
  return: 'Devolução',
  purchase: 'Compra',
  transfer: 'Transferência',
  inventory: 'Inventário',
  adjustment: 'Ajustamento',
  loss: 'Perda',
  damage: 'Dano',
  internal_use: 'Consumo interno',
  production: 'Produção/Receita',
  waste: 'Desperdício',
};

export const StockView: React.FC<StockViewProps> = ({
  org,
  branchId,
  products,
  movements,
  actor,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<StockMovementType>('in');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);
  const inventoryValue = useMemo(
    () => physicalProducts.reduce((sum, p) => sum + Math.max(0, p.stock) * p.costPrice, 0),
    [physicalProducts],
  );
  const lowStockCount = useMemo(
    () => physicalProducts.filter((p) => p.stock <= p.minStock).length,
    [physicalProducts],
  );

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = physicalProducts.find((p) => p.id === productId);
    const val = Math.abs(Number(qty) || 0);
    if (!prod || val <= 0 || !reason.trim()) return;
    const isSubtract = ['loss', 'damage', 'internal_use', 'waste', 'transfer'].includes(type);
    const delta = isSubtract ? -val : type === 'inventory' ? val - prod.stock : val;

    setBusy(true);
    try {
      await recordStockAdjustment({
        orgId: org.id,
        product: prod,
        type,
        quantityDelta: delta,
        reason: reason.trim(),
        branchId,
        actor,
      });
      setQty('');
      setReason('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Livro de movimentos imutável · {pluralize(movements.length, 'registo', 'registos')}</p>
          <h1 className="mt-1 page-title font-bold">Stock e inventário</h1>
        </div>
        <button
          onClick={() =>
            downloadCsv(
              'movimentos-stock.csv',
              ['Data', 'Produto', 'Tipo', 'Delta', 'StockAnterior', 'StockNovo', 'Motivo', 'Operador'],
              movements.map((m) => [
                formatDateTime(m.createdAt),
                m.productName,
                MOV_LABELS[m.type],
                m.quantityDelta,
                m.previousStock,
                m.newStock,
                m.reason || '',
                m.createdByName || '',
              ]),
            )
          }
          className="press-scale inline-flex items-center gap-2 px-3.5 min-h-[40px] py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar livro
        </button>
      </div>

      <div className="pos-kpi-grid grid-cols-1 sm:grid-cols-3 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-slate-500">Valor em inventário (custo)</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums">{formatMoney(inventoryValue, cur)}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Artigos físicos ativos</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums">{physicalProducts.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Abaixo do stock mínimo</p>
          <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${lowStockCount > 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>
            {lowStockCount}
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleAdjust(e)}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">Registar movimento de stock</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <select
            required
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="min-w-0 h-10 sm:col-span-2 xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="">Selecionar produto...</option>
            {physicalProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (atual: {p.stock} {p.unit})
              </option>
            ))}
          </select>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as StockMovementType)}
            className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
          >
            <option value="in">Entrada</option>
            <option value="inventory">Contagem inventário</option>
            <option value="adjustment">Ajustamento (+)</option>
            <option value="loss">Perda (-)</option>
            <option value="damage">Dano (-)</option>
            <option value="waste">Desperdício (-)</option>
            <option value="internal_use">Consumo interno (-)</option>
            <option value="transfer">Transferência (-)</option>
          </select>
          <input
            type="number"
            min="0.001"
            step="0.001"
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder={type === 'inventory' ? 'Qtd contada' : 'Quantidade'}
            className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
          />
          <button
            type="submit"
            disabled={busy || !productId}
            className="press-scale h-10 sm:col-span-2 xl:col-span-1 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            Lançar movimento
          </button>
        </div>
        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Justificação obrigatória (ex: contagem mensal, avaria no transporte...)"
          className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
        />
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Histórico imutável de movimentos</h2>
        </div>
        {movements.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Ainda não existem movimentos registados.</div>
        ) : (
          <div className="overflow-x-auto scrollbar-subtle">
            <table className="w-full min-w-[620px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-medium">Data</th>
                  <th className="py-2.5 px-4 font-medium">Produto</th>
                  <th className="py-2.5 px-4 font-medium">Tipo</th>
                  <th className="py-2.5 px-4 font-medium text-right">Delta</th>
                  <th className="py-2.5 px-4 font-medium text-right">Anterior → Novo</th>
                  <th className="py-2.5 px-4 font-medium">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.slice((Math.min(page, Math.max(1, Math.ceil(movements.length / pageSize))) - 1) * pageSize, Math.min(page, Math.max(1, Math.ceil(movements.length / pageSize))) * pageSize).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                    <td className="py-2.5 px-4 font-medium max-w-[240px] break-words">{m.productName}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">{MOV_LABELS[m.type]}</td>
                    <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${m.quantityDelta < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      {m.quantityDelta > 0 ? `+${formatNumber(m.quantityDelta)}` : formatNumber(m.quantityDelta)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatNumber(m.previousStock)} → {formatNumber(m.newStock)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 max-w-[260px] break-words">{m.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TablePagination
              totalItems={movements.length}
              pageSize={pageSize}
              currentPage={page}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </div>
  );
};
