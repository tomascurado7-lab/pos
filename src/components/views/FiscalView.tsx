import React, { useState } from 'react';
import { Download, FileCheck2 } from 'lucide-react';
import { downloadCsv, formatDateTime, formatMoney } from '../../lib/constants';
import { issueFiscalDocument, saveFiscalProfile } from '../../lib/posService';
import type { FiscalDocType, FiscalDocument, FiscalProfile, Organization, Sale } from '../../types/pos';

interface FiscalViewProps {
  org: Organization;
  profile: FiscalProfile | null;
  documents: FiscalDocument[];
  sales: Sale[];
  actorUid: string;
  onRefresh: () => Promise<void>;
}

const DOC_LABELS: Record<FiscalDocType, string> = {
  fatura: 'Fatura',
  fatura_recibo: 'Fatura-recibo',
  recibo: 'Recibo',
  nota_credito: 'Nota de crédito',
  nota_debito: 'Nota de débito',
  guia_remessa: 'Guia de remessa',
};

export const FiscalView: React.FC<FiscalViewProps> = ({
  org,
  profile,
  documents,
  sales,
  actorUid,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const [legalName, setLegalName] = useState(profile?.legalName || org.name);
  const [nuit, setNuit] = useState(profile?.nuit || org.nuit || '');
  const [taxRegime, setTaxRegime] = useState<FiscalProfile['taxRegime']>(profile?.taxRegime || 'geral');
  const [ivaRate, setIvaRate] = useState(String(profile?.ivaRate ?? org.defaultTaxRate ?? 16));
  const [seriesPrefix, setSeriesPrefix] = useState(profile?.seriesPrefix || 'FT2026');
  const [docType, setDocType] = useState<FiscalDocType>('fatura_recibo');
  const [saleId, setSaleId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerNuit, setCustomerNuit] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveFiscalProfile(org.id, {
        legalName: legalName.trim(),
        nuit: nuit.trim(),
        taxRegime,
        ivaRate: Number(ivaRate) || 0,
        seriesPrefix: seriesPrefix.trim() || 'FT2026',
        notes: 'Perfil fiscal desacoplado das vendas comerciais. Pendente de validação formal AT.',
      });
      setMsg('Perfil fiscal guardado com sucesso.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const sale = sales.find((s) => s.id === saleId);
    const total = sale ? sale.total : Number(amountInput) || 0;
    if (total <= 0) return;
    const rate = Number(ivaRate) || 0;
    const taxAmount = taxRegime === 'isento' ? 0 : Number(((total * rate) / (100 + rate)).toFixed(2));
    const subtotal = Number((total - taxAmount).toFixed(2));

    setBusy(true);
    try {
      const issued = await issueFiscalDocument({
        orgId: org.id,
        docType,
        series: seriesPrefix.trim() || 'FT2026',
        customerName: customerName.trim() || sale?.customerName || 'Consumidor Final',
        customerNuit: customerNuit.trim(),
        subtotal,
        taxAmount,
        total,
        saleId: sale?.id,
        reason: reason.trim(),
        actorUid,
        seqNumber: documents.length + 1,
      });
      setMsg(`Rascunho documental ${issued.number} registado (estado: pendente de validação AT).`);
      setAmountInput('');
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
          <p className="text-xs text-slate-500">Módulo desacoplado das vendas comerciais · Moçambique (AT)</p>
          <h1 className="mt-1 page-title font-bold">Fiscalidade e documentos</h1>
        </div>
        <button
          onClick={() =>
            downloadCsv(
              'documentos-fiscais-rascunho.csv',
              ['Numero', 'Tipo', 'Data', 'Cliente', 'NUIT', 'Subtotal', 'Imposto', 'Total', 'EstadoCertificacao'],
              documents.map((d) => [
                d.number,
                DOC_LABELS[d.docType],
                formatDateTime(d.createdAt),
                d.customerName || '',
                d.customerNuit || '',
                d.subtotal.toFixed(2),
                d.taxAmount.toFixed(2),
                d.total.toFixed(2),
                'Pendente validação AT',
              ]),
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <Download className="w-3.5 h-3.5" />
          Exportar CSV
        </button>
      </div>

      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
        <p className="font-semibold">Estado de conformidade: Não certificado / Pendente de validação formal AT</p>
        <p>
          Os documentos gerados neste módulo são imutáveis para efeitos de preparação, auditoria e exportação técnica, mas não substituem software certificado ou autorização expressa da Autoridade Tributária de Moçambique. As taxas e regimes devem ser validados com o seu contabilista.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6">
        <form onSubmit={(e) => void handleSaveProfile(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Perfil fiscal da organização</h2>
          <input value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Denominação legal" className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={nuit} onChange={(e) => setNuit(e.target.value)} placeholder="NUIT" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono" />
            <select value={taxRegime} onChange={(e) => setTaxRegime(e.target.value as FiscalProfile['taxRegime'])} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              <option value="geral">Regime geral</option>
              <option value="simplificado">Regime simplificado</option>
              <option value="isento">Isento</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Taxa configurável (%)</label>
              <input type="number" min="0" max="100" step="0.5" value={ivaRate} onChange={(e) => setIvaRate(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Prefixo de série</label>
              <input value={seriesPrefix} onChange={(e) => setSeriesPrefix(e.target.value)} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="press-scale px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
            Guardar perfil fiscal
          </button>
        </form>

        <form onSubmit={(e) => void handleIssue(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Emitir documento (registo imutável)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={docType} onChange={(e) => setDocType(e.target.value as FiscalDocType)} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              {Object.entries(DOC_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={saleId} onChange={(e) => setSaleId(e.target.value)} className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
              <option value="">Sem venda associada</option>
              {sales.filter((s) => s.status !== 'suspended').slice(0, 30).map((s) => (
                <option key={s.id} value={s.id}>{s.receiptNumber} · {formatMoney(s.total, cur)}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Cliente" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
            <input value={customerNuit} onChange={(e) => setCustomerNuit(e.target.value)} placeholder="NUIT do cliente" className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono" />
          </div>
          {!saleId && (
            <input type="number" min="0.01" step="0.01" required value={amountInput} onChange={(e) => setAmountInput(e.target.value)} placeholder={`Valor total (${cur})`} className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums" />
          )}
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo / observação (obrigatório em notas de crédito)" className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <button type="submit" disabled={busy} className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
            <FileCheck2 className="w-3.5 h-3.5" />
            Registar documento
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Documentos registados ({documents.length})</h2>
        </div>
        {documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Nenhum documento fiscal registado ainda.</div>
        ) : (
          <div className="overflow-x-auto scrollbar-subtle">
            <table className="w-full min-w-[600px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-medium">Número</th>
                  <th className="py-2.5 px-4 font-medium">Tipo</th>
                  <th className="py-2.5 px-4 font-medium">Cliente</th>
                  <th className="py-2.5 px-4 font-medium">Validação</th>
                  <th className="py-2.5 px-4 font-medium text-right">Imposto</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {documents.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 px-4 font-mono font-medium">{d.number}</td>
                    <td className="py-2.5 px-4">{DOC_LABELS[d.docType]}</td>
                    <td className="py-2.5 px-4">{d.customerName || '—'}</td>
                    <td className="py-2.5 px-4 text-amber-700 dark:text-amber-400">Pendente AT</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatMoney(d.taxAmount, cur)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{formatMoney(d.total, cur)}</td>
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
