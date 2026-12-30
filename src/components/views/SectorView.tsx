import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatDateTime, formatMoney, SECTORS } from '../../lib/constants';
import { deleteSectorRecord, saveSectorRecord } from '../../lib/posService';
import type { Organization, SectorRecord } from '../../types/pos';

interface SectorViewProps {
  org: Organization;
  branchId?: string;
  records: SectorRecord[];
  actorUid: string;
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS = ['Aberto', 'Em preparação', 'Pronto', 'Concluído', 'Cancelado'];

export const SectorView: React.FC<SectorViewProps> = ({
  org,
  branchId,
  records,
  actorUid,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const sectorCfg = SECTORS.find((s) => s.id === org.sector) ?? SECTORS[0];
  const [title, setTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [assignee, setAssignee] = useState('');
  const [total, setTotal] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await saveSectorRecord(
        org.id,
        {
          sector: org.sector,
          kind: sectorCfg.specializedKind || 'order',
          title: title.trim(),
          status: 'Aberto',
          customerName: customerName.trim(),
          assignee: assignee.trim(),
          total: Number(total) || 0,
          notes: notes.trim(),
          branchId,
        },
        actorUid,
      );
      setTitle('');
      setCustomerName('');
      setAssignee('');
      setTotal('');
      setNotes('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Módulo especializado adaptado ao setor · {sectorCfg.label}</p>
        <h1 className="mt-1 page-title font-bold">
          {sectorCfg.specializedLabel || `Operações — ${sectorCfg.label}`}
        </h1>
      </div>

      <form onSubmit={(e) => void handleAdd(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold">Novo registo operacional</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={sectorCfg.specializedPlaceholder || 'Descrição / referência'} className="min-w-0 h-10 sm:col-span-2 xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Cliente" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Responsável / profissional" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="number" min="0" step="0.01" value={total} onChange={(e) => setTotal(e.target.value)} placeholder={`Valor estimado (${cur})`} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notas / modificadores / detalhes" className="min-w-0 h-10 sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
        </div>
        <button type="submit" disabled={busy || !title.trim()} className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40">
          <Plus className="w-3.5 h-3.5" />
          Adicionar registo
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {records.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
            Nenhum registo operacional para {sectorCfg.label} ainda.
          </div>
        ) : (
          records.map((rec) => (
            <div key={rec.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">{formatDateTime(rec.createdAt)}</p>
                  <h3 className="mt-0.5 text-sm font-semibold break-words">{rec.title}</h3>
                </div>
                <button onClick={() => void deleteSectorRecord(org.id, rec.id).then(onRefresh)} className="text-slate-400 hover:text-red-600 shrink-0" aria-label="Eliminar">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                {[rec.customerName, rec.assignee].filter(Boolean).join(' · ') || '—'}
              </p>
              {rec.notes && <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">{rec.notes}</p>}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <select
                  value={rec.status}
                  onChange={(e) =>
                    void saveSectorRecord(org.id, { ...rec, status: e.target.value }, actorUid, rec).then(onRefresh)
                  }
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                >
                  {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <span className="font-mono text-xs font-semibold tabular-nums">{formatMoney(rec.total, cur)}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
