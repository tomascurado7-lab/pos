import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { formatDateTime, formatMoney } from '../../lib/constants';
import {
  addCashMovement,
  closeCashSession,
  createCashRegister,
  openCashSession,
} from '../../lib/posService';
import type { CashMovement, CashRegister, CashSession, Organization } from '../../types/pos';

interface CashRegisterViewProps {
  org: Organization;
  branchId?: string;
  registers: CashRegister[];
  sessions: CashSession[];
  movements: CashMovement[];
  actor: { uid: string; name: string };
  onRefresh: () => Promise<void>;
}

export const CashRegisterView: React.FC<CashRegisterViewProps> = ({
  org,
  branchId,
  registers,
  sessions,
  movements,
  actor,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const [newRegName, setNewRegName] = useState('');
  const [newRegCode, setNewRegCode] = useState('');
  const [openReg, setOpenReg] = useState<CashRegister | null>(null);
  const [openingFloat, setOpeningFloat] = useState('0');
  const [movSession, setMovSession] = useState<CashSession | null>(null);
  const [movType, setMovType] = useState<'in' | 'out' | 'expense' | 'withdrawal'>('out');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');
  const [closeSession, setCloseSession] = useState<CashSession | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [diffReason, setDiffReason] = useState('');
  const [busy, setBusy] = useState(false);

  const activeSessions = sessions.filter((s) => s.status === 'open');
  const closedSessions = sessions.filter((s) => s.status === 'closed');

  const handleCreateRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRegName.trim()) return;
    setBusy(true);
    try {
      await createCashRegister(
        org.id,
        newRegName.trim(),
        newRegCode.trim() || `CX-0${registers.length + 1}`,
        branchId,
      );
      setNewRegName('');
      setNewRegCode('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openReg) return;
    setBusy(true);
    try {
      await openCashSession({
        orgId: org.id,
        register: openReg,
        openingFloat: Number(openingFloat) || 0,
        branchId,
        actor,
      });
      setOpenReg(null);
      setOpeningFloat('0');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movSession || !Number(movAmount) || !movReason.trim()) return;
    setBusy(true);
    try {
      await addCashMovement({
        orgId: org.id,
        session: movSession,
        type: movType,
        amount: Number(movAmount),
        reason: movReason.trim(),
        actor,
      });
      setMovSession(null);
      setMovAmount('');
      setMovReason('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeSession) return;
    setBusy(true);
    try {
      await closeCashSession({
        orgId: org.id,
        session: closeSession,
        countedCash: Number(countedCash) || 0,
        differenceReason: diffReason.trim(),
        actor,
      });
      setCloseSession(null);
      setCountedCash('');
      setDiffReason('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Turnos, movimentos e fecho cego · {org.name}</p>
        <h1 className="mt-1 page-title font-bold">Caixa</h1>
      </div>

      {/* Terminais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {registers.map((reg) => {
          const openSess = activeSessions.find((s) => s.registerId === reg.id);
          return (
            <div key={reg.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">{reg.code} · {openSess ? 'Aberta' : 'Fechada'}</p>
                <h2 className="mt-1 text-base font-semibold">{reg.name}</h2>
                {openSess ? (
                  <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <p>Operador: {openSess.openedByName}</p>
                    <p className="font-mono tabular-nums">Esperado: <strong className="text-slate-900 dark:text-slate-100">{formatMoney(openSess.expectedCash, cur)}</strong></p>
                    <p className="font-mono tabular-nums">Fundo inicial: {formatMoney(openSess.openingFloat, cur)}</p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">Pronta para abertura de novo turno.</p>
                )}
              </div>
              {openSess ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => setMovSession(openSess)}
                    className="flex-1 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Movimento
                  </button>
                  <button
                    onClick={() => {
                      setCloseSession(openSess);
                      setCountedCash(String(openSess.expectedCash));
                    }}
                    className="flex-1 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  >
                    Fechar caixa
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setOpenReg(reg)}
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Abrir turno
                </button>
              )}
            </div>
          );
        })}

        <form
          onSubmit={(e) => void handleCreateRegister(e)}
          className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 p-5 space-y-3"
        >
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Novo terminal / caixa</p>
          <input
            type="text"
            value={newRegName}
            onChange={(e) => setNewRegName(e.target.value)}
            placeholder="Ex: Caixa 02"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newRegCode}
            onChange={(e) => setNewRegCode(e.target.value)}
            placeholder="Código (opcional)"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={busy || !newRegName.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar terminal
          </button>
        </form>
      </div>

      {/* Movimentos recentes */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold">Movimentos de caixa</h2>
        {movements.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Sem entradas, despesas ou levantamentos manuais registados.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2 font-medium">Data</th>
                  <th className="py-2 font-medium">Tipo</th>
                  <th className="py-2 font-medium">Motivo</th>
                  <th className="py-2 font-medium">Operador</th>
                  <th className="py-2 font-medium text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.slice(0, 20).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 text-slate-500 whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                    <td className="py-2">{m.type === 'in' ? 'Entrada' : m.type === 'expense' ? 'Despesa' : m.type === 'withdrawal' ? 'Levantamento' : 'Saída'}</td>
                    <td className="py-2">{m.reason}</td>
                    <td className="py-2 text-slate-500">{m.createdByName || '—'}</td>
                    <td className="py-2 text-right font-mono tabular-nums font-medium">
                      {m.type === 'in' ? '+' : '-'} {formatMoney(m.amount, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Histórico de fechos */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold">Histórico de fechos</h2>
        {closedSessions.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Nenhum turno fechado até ao momento.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2 font-medium">Caixa</th>
                  <th className="py-2 font-medium">Fecho</th>
                  <th className="py-2 font-medium text-right">Esperado</th>
                  <th className="py-2 font-medium text-right">Contado</th>
                  <th className="py-2 font-medium text-right">Diferença</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {closedSessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 font-medium">{s.registerName}</td>
                    <td className="py-2 text-slate-500">{formatDateTime(s.closedAt)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatMoney(s.expectedCash, cur)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatMoney(s.countedCash ?? 0, cur)}</td>
                    <td className={`py-2 text-right font-mono tabular-nums font-medium ${(s.difference ?? 0) !== 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      {formatMoney(s.difference ?? 0, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Abrir */}
      {openReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <form onSubmit={(e) => void handleOpen(e)} className="w-full max-w-sm max-h-[90dvh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
              <h3 className="text-base font-semibold truncate">Abrir {openReg.name}</h3>
              <button type="button" onClick={() => setOpenReg(null)} aria-label="Fechar" className="press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Fundo inicial ({cur})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col-reverse sm:flex-row gap-2 shrink-0">
              <button type="button" onClick={() => setOpenReg(null)} className="sm:w-auto w-full min-h-[42px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                Cancelar
              </button>
              <button type="submit" disabled={busy} className="press-scale flex-1 min-h-[42px] rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50">
                Confirmar abertura
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Movimento */}
      {movSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <form onSubmit={(e) => void handleMovement(e)} className="w-full max-w-sm max-h-[90dvh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
              <h3 className="text-base font-semibold truncate">Movimento em {movSession.registerName}</h3>
              <button type="button" onClick={() => setMovSession(null)} aria-label="Fechar" className="press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3.5">
              <select
                value={movType}
                onChange={(e) => setMovType(e.target.value as typeof movType)}
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="in">Entrada de troco / reforço</option>
                <option value="out">Saída de caixa</option>
                <option value="expense">Despesa rápida</option>
                <option value="withdrawal">Levantamento / sangria</option>
              </select>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={movAmount}
                onChange={(e) => setMovAmount(e.target.value)}
                placeholder={`Valor (${cur})`}
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
              />
              <input
                type="text"
                required
                value={movReason}
                onChange={(e) => setMovReason(e.target.value)}
                placeholder="Justificação obrigatória"
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col-reverse sm:flex-row gap-2 shrink-0">
              <button type="button" onClick={() => setMovSession(null)} className="sm:w-auto w-full min-h-[42px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                Cancelar
              </button>
              <button type="submit" disabled={busy} className="press-scale flex-1 min-h-[42px] rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold disabled:opacity-50">
                Registar movimento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Fechar */}
      {closeSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <form onSubmit={(e) => void handleClose(e)} className="w-full max-w-sm max-h-[90dvh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
              <h3 className="text-base font-semibold truncate">Fechar {closeSession.registerName}</h3>
              <button type="button" onClick={() => setCloseSession(null)} aria-label="Fechar" className="press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <div className="text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex justify-between">
                <span>Saldo esperado</span>
                <span className="font-mono font-semibold tabular-nums">{formatMoney(closeSession.expectedCash, cur)}</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Dinheiro contado ({cur})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <input
                type="text"
                value={diffReason}
                onChange={(e) => setDiffReason(e.target.value)}
                placeholder="Justificação de diferença (se houver)"
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-col-reverse sm:flex-row gap-2 shrink-0">
              <button type="button" onClick={() => setCloseSession(null)} className="sm:w-auto w-full min-h-[42px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">
                Cancelar
              </button>
              <button type="submit" disabled={busy} className="press-scale flex-1 min-h-[42px] rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold disabled:opacity-50">
                Concluir fecho
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
