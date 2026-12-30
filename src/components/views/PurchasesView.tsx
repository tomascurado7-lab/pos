import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { formatDateTime, formatMoney } from '../../lib/constants';
import { createPurchaseOrder, receivePurchaseOrder, saveSupplier } from '../../lib/posService';
import type { Organization, Product, PurchaseOrder, Supplier } from '../../types/pos';

interface PurchasesViewProps {
  org: Organization;
  branchId?: string;
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  products: Product[];
  actor: { uid: string; name: string };
  onRefresh: () => Promise<void>;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  org,
  branchId,
  suppliers,
  purchaseOrders,
  products,
  actor,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supNuit, setSupNuit] = useState('');
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState('10');
  const [poCost, setPoCost] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    setBusy(true);
    try {
      await saveSupplier(org.id, {
        name: supName.trim(),
        phone: supPhone.trim(),
        nuit: supNuit.trim(),
        balance: 0,
      });
      setSupName('');
      setSupPhone('');
      setSupNuit('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === poSupplierId);
    const prod = products.find((p) => p.id === poProductId);
    const qty = Number(poQty) || 0;
    const cost = poCost === '' ? (prod?.costPrice || 0) : (Number(poCost) || 0);
    if (!sup || !prod || qty <= 0) return;
    setBusy(true);
    try {
      await createPurchaseOrder({
        orgId: org.id,
        supplier: sup,
        branchId,
        items: [
          {
            productId: prod.id,
            productName: prod.name,
            quantity: qty,
            unitCost: cost,
            lineTotal: Number((qty * cost).toFixed(2)),
          },
        ],
        actor,
      });
      setPoCost('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReceive = async (po: PurchaseOrder) => {
    setBusy(true);
    try {
      await receivePurchaseOrder({ orgId: org.id, po, productsSnapshot: products, actor });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Encomenda separada da receção física · o stock só aumenta ao receber</p>
        <h1 className="mt-1 page-title font-bold">Compras e fornecedores</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6">
        <form onSubmit={(e) => void handleAddSupplier(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Novo fornecedor</h2>
          <input required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Nome do fornecedor" className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Telefone" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
            <input value={supNuit} onChange={(e) => setSupNuit(e.target.value)} placeholder="NUIT" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono" />
          </div>
          <button type="submit" disabled={busy || !supName.trim()} className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40">
            <Plus className="w-3.5 h-3.5" />
            Registar fornecedor
          </button>
        </form>

        <form onSubmit={(e) => void handleCreatePo(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Nova encomenda de compra</h2>
          <select required value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
            <option value="">Selecionar fornecedor...</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select required value={poProductId} onChange={(e) => setPoProductId(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
            <option value="">Selecionar produto...</option>
            {products.filter((p) => !p.isService).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="number" min="1" step="1" required value={poQty} onChange={(e) => setPoQty(e.target.value)} placeholder="Quantidade" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums" />
            <input type="number" min="0" step="0.01" value={poCost} onChange={(e) => setPoCost(e.target.value)} placeholder={`Custo unit. (${cur})`} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums" />
          </div>
          <button type="submit" disabled={busy || !poSupplierId || !poProductId} className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40">
            Criar encomenda
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Encomendas ({purchaseOrders.length})</h2>
        </div>
        {purchaseOrders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Nenhuma encomenda registada.</div>
        ) : (
          <div className="overflow-x-auto scrollbar-subtle">
            <table className="w-full min-w-[640px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-medium">Número</th>
                  <th className="py-2.5 px-4 font-medium">Fornecedor</th>
                  <th className="py-2.5 px-4 font-medium">Data</th>
                  <th className="py-2.5 px-4 font-medium">Estado</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchaseOrders.map((po) => (
                  <tr key={po.id}>
                    <td className="py-2.5 px-4 font-mono font-medium">{po.number}</td>
                    <td className="py-2.5 px-4">{po.supplierName || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-500">{formatDateTime(po.createdAt)}</td>
                    <td className="py-2.5 px-4">
                      {po.status === 'received' ? 'Recebida' : po.status === 'ordered' ? 'Encomendada' : po.status === 'cancelled' ? 'Cancelada' : 'Rascunho'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{formatMoney(po.total, cur)}</td>
                    <td className="py-2.5 px-4 text-right">
                      {po.status === 'ordered' && (
                        <button
                          onClick={() => void handleReceive(po)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700"
                        >
                          <Check className="w-3 h-3" />
                          Receber stock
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

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold mb-3">Fornecedores cadastrados ({suppliers.length})</h2>
        {suppliers.length === 0 ? (
          <p className="text-xs text-slate-500">Sem fornecedores ainda.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {suppliers.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{s.name}</p>
                  <p className="text-slate-500">{s.phone || 'Sem telefone'} · NUIT: {s.nuit || '—'}</p>
                </div>
                <span className="font-mono tabular-nums">{formatMoney(s.balance, cur)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
