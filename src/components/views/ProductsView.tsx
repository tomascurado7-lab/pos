import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  ChevronDown,
  Download,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { TablePagination } from '../TablePagination';
import { downloadCsv, FIELD_LIMITS, formatMoney, formatNumber, SECTORS } from '../../lib/constants';
import { createCategory, deleteCategory, saveProduct } from '../../lib/posService';
import type { Branch, Category, Organization, Product, RecipeItem, Supplier } from '../../types/pos';

interface ProductsViewProps {
  org: Organization;
  products: Product[];
  categories: Category[];
  suppliers: Supplier[];
  branches?: Branch[];
  activeBranchId?: string;
  actor: { uid: string; name: string };
  onRefresh: () => Promise<void>;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  org,
  products,
  categories,
  suppliers,
  branches = [],
  activeBranchId,
  actor,
  onRefresh,
}) => {
  const cur = org.currency || 'MZN';
  const sectorCfg = SECTORS.find((s) => s.id === org.sector) ?? SECTORS[0];
  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null,
    [branches, activeBranchId],
  );

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [newCatName, setNewCatName] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState('');
  const [imgPreviewFailed, setImgPreviewFailed] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  // Form state
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState(sectorCfg.units[0] || 'un');
  const [costPrice, setCostPrice] = useState('0');
  const [salePrice, setSalePrice] = useState('0');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [taxRate, setTaxRate] = useState(String(org.defaultTaxRate ?? 16));
  const [variants, setVariants] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [isService, setIsService] = useState(false);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([]);
  const [ingId, setIngId] = useState('');
  const [ingQty, setIngQty] = useState('1');

  useEffect(() => {
    if (!modalOpen || scannerOpen || busy) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, scannerOpen, busy]);

  const clearFieldError = (field: string) => {
    setFormErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku('');
    setBarcode('');
    setCategoryId('');
    setUnit(sectorCfg.units[0] || 'un');
    setCostPrice('0');
    setSalePrice('0');
    setStock('0');
    setMinStock('5');
    setTaxRate(String(org.defaultTaxRate ?? 16));
    setVariants('');
    setExpiryDate('');
    setSerialNumber('');
    setSupplierId('');
    setIsService(false);
    setDescription('');
    setImageUrl('');
    setImgPreviewFailed(false);
    setRecipeItems([]);
    setIngId('');
    setIngQty('1');
    setFormErrors({});
    setSaveError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku || '');
    setBarcode(p.barcode || '');
    setCategoryId(p.categoryId || '');
    setUnit(p.unit);
    setCostPrice(String(p.costPrice));
    setSalePrice(String(p.salePrice));
    setStock(String(p.stock));
    setMinStock(String(p.minStock));
    setTaxRate(String(p.taxRate));
    setVariants(p.variants || '');
    setExpiryDate(p.expiryDate || '');
    setSerialNumber(p.serialNumber || '');
    setSupplierId(p.supplierId || '');
    setIsService(Boolean(p.isService));
    setDescription(p.description || '');
    setImageUrl(p.imageUrl || '');
    setImgPreviewFailed(false);
    setRecipeItems(p.recipeItems || []);
    setIngId('');
    setIngQty('1');
    setFormErrors({});
    setSaveError('');
    setModalOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, catFilter]);

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) {
      errs.name = 'Indique o nome do produto ou serviço.';
    }
    const parsedCost = Number(costPrice);
    if (costPrice.trim() !== '' && (Number.isNaN(parsedCost) || parsedCost < 0)) {
      errs.costPrice = 'O preço de compra não pode ser negativo.';
    }
    const parsedSale = Number(salePrice);
    if (salePrice.trim() === '' || Number.isNaN(parsedSale) || parsedSale < 0) {
      errs.salePrice = 'Indique um preço de venda válido.';
    }
    const parsedTax = Number(taxRate);
    if (taxRate.trim() !== '' && (Number.isNaN(parsedTax) || parsedTax < 0 || parsedTax > 100)) {
      errs.taxRate = 'O imposto deve estar entre 0% e 100%.';
    }
    if (!isService) {
      if (!editing) {
        const parsedStock = Number(stock);
        if (stock.trim() !== '' && (Number.isNaN(parsedStock) || parsedStock < 0)) {
          errs.stock = 'O stock inicial não pode ser negativo.';
        }
      }
      const parsedMin = Number(minStock);
      if (minStock.trim() !== '' && (Number.isNaN(parsedMin) || parsedMin < 0)) {
        errs.minStock = 'O stock mínimo não pode ser negativo.';
      }
    }
    if (imageUrl.trim() && !/^(https?:\/\/|\/)/i.test(imageUrl.trim())) {
      errs.imageUrl = 'Use um endereço válido iniciado por https:// ou http://.';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setSaveError('');
    if (!validateForm()) return;

    setBusy(true);
    try {
      const cat = categories.find((c) => c.id === categoryId);
      // On edit, preserve current stock so changes always occur through inventory movements.
      const resolvedStock = editing ? editing.stock : isService ? 0 : Math.max(0, Number(stock) || 0);
      await saveProduct(
        org.id,
        {
          name: name.trim(),
          sku: sku.trim(),
          barcode: barcode.trim(),
          categoryId: cat?.id || '',
          categoryName: cat?.name || '',
          unit,
          costPrice: Math.max(0, Number(costPrice) || 0),
          salePrice: Math.max(0, Number(salePrice) || 0),
          stock: resolvedStock,
          minStock: Math.max(0, Number(minStock) || 0),
          taxRate: Math.max(0, Math.min(100, Number(taxRate) || 0)),
          variants: variants.trim(),
          expiryDate: expiryDate.trim(),
          serialNumber: serialNumber.trim(),
          supplierId: supplierId.trim(),
          isService,
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          recipeItems,
          active: true,
        },
        actor,
        editing || undefined,
      );
      setModalOpen(false);
      setFeedback(editing ? 'Produto atualizado.' : 'Produto adicionado ao catálogo.');
      await onRefresh();
    } catch (err) {
      setSaveError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Não foi possível guardar o produto. Verifique a ligação e tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setBusy(true);
    try {
      await createCategory(org.id, newCatName.trim());
      setNewCatName('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      `produtos-${org.name.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Nome', 'SKU', 'CodigoBarras', 'Categoria', 'Unidade', 'Custo', 'Venda', 'Stock', 'StockMinimo', 'Imposto'],
      products.map((p) => [
        p.name,
        p.sku || '',
        p.barcode || '',
        p.categoryName || '',
        p.unit,
        p.costPrice,
        p.salePrice,
        p.stock,
        p.minStock,
        p.taxRate,
      ]),
    );
  };

  const handleImportCsv = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setFeedback('Ficheiro CSV sem linhas de dados.');
      return;
    }
    const sep = lines[0].includes(';') ? ';' : ',';
    let imported = 0;
    setBusy(true);
    try {
      for (const line of lines.slice(1, 51)) {
        const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
        if (!cols[0]) continue;
        await saveProduct(
          org.id,
          {
            name: cols[0],
            sku: cols[1] || '',
            barcode: cols[2] || '',
            categoryName: cols[3] || '',
            unit: cols[4] || 'un',
            costPrice: Number(cols[5]) || 0,
            salePrice: Number(cols[6]) || 0,
            stock: Number(cols[7]) || 0,
            minStock: Number(cols[8]) || 5,
            taxRate: Number(cols[9]) || org.defaultTaxRate || 0,
            active: true,
          },
          actor,
        );
        imported++;
      }
      setFeedback(`${imported} produtos importados a partir do CSV.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const profitability = useMemo(() => {
    const c = Number(costPrice) || 0;
    const s = Number(salePrice) || 0;
    const profit = s - c;
    if (s <= 0) {
      return { percentLabel: '—', profitLabel: formatMoney(0, cur), tone: 'neutral' as const };
    }
    const pct = (profit / s) * 100;
    return {
      percentLabel: `${pct.toFixed(1)}%`,
      profitLabel: `${profit >= 0 ? '+' : ''}${formatMoney(profit, cur)}`,
      tone: profit < 0 ? ('negative' as const) : profit === 0 ? ('neutral' as const) : ('positive' as const),
    };
  }, [costPrice, salePrice, cur]);

  const inputBase =
    'w-full h-11 min-h-[44px] rounded-lg border bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0 disabled:bg-slate-100 disabled:text-slate-500 dark:disabled:bg-slate-900 dark:disabled:text-slate-400 disabled:cursor-not-allowed';
  const inputValid =
    'border-slate-300 dark:border-slate-700 focus:border-slate-900 focus:ring-slate-900/15 dark:focus:border-slate-300 dark:focus:ring-slate-100/20';
  const inputInvalid =
    'border-red-500 dark:border-red-500 focus:border-red-600 focus:ring-red-500/20';
  const labelCls = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Catálogo · {products.length} artigos · {categories.length} categorias</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">Produtos e serviços</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Importar CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportCsv(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar
          </button>
          <button
            onClick={openCreate}
            className="press-scale inline-flex items-center gap-1.5 px-4 min-h-[40px] py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo produto
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 flex justify-between gap-3">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} aria-label="Fechar aviso"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Categorias inline */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-subtle pb-1 md:pb-0 min-w-0">
          <button
            onClick={() => setCatFilter('all')}
            className={`px-3 min-h-[36px] py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              catFilter === 'all' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Todas
          </button>
          {categories.map((c) => (
            <div key={c.id} className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
              <button
                onClick={() => setCatFilter(c.id)}
                className={`px-2.5 min-h-[34px] py-1 text-xs font-medium whitespace-nowrap ${
                  catFilter === c.id ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {c.name}
              </button>
              <button
                onClick={() => void deleteCategory(org.id, c.id).then(onRefresh)}
                className="px-2 min-h-[34px] text-slate-400 hover:text-red-600"
                title="Remover categoria"
                aria-label={`Remover categoria ${c.name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={(e) => void handleCreateCategory(e)} className="flex gap-2 w-full md:w-auto shrink-0">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nova categoria..."
            className="flex-1 md:flex-none md:w-44 min-w-0 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
          />
          <button
            type="submit"
            disabled={busy || !newCatName.trim()}
            className="press-scale px-3 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Adicionar
          </button>
        </form>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar por nome, SKU ou código de barras..."
          className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm"
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Sem produtos neste filtro</p>
            <p className="mt-1 text-xs text-slate-500">Crie o primeiro produto manualmente ou importe um ficheiro CSV.</p>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-subtle">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-3 px-4 font-medium">Produto</th>
                  <th className="py-3 px-4 font-medium">Código / SKU</th>
                  <th className="py-3 px-4 font-medium text-right">Custo</th>
                  <th className="py-3 px-4 font-medium text-right">Venda</th>
                  <th className="py-3 px-4 font-medium text-right">Margem</th>
                  <th className="py-3 px-4 font-medium text-right">Stock</th>
                  <th className="py-3 px-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.slice((Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) - 1) * pageSize, Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) * pageSize).map((p) => {
                  const margin = p.salePrice > 0 ? `${(((p.salePrice - p.costPrice) / p.salePrice) * 100).toFixed(0)}%` : '—';
                  const isLow = !p.isService && p.stock <= p.minStock;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 max-w-[260px]">
                        <p className="font-medium text-slate-900 dark:text-slate-100 break-words">{p.name}</p>
                        <p className="text-xs text-slate-500 break-words">
                          {[p.categoryName || 'Sem categoria', p.isService ? 'Serviço' : p.unit, p.variants].filter(Boolean).join(' · ')}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 max-w-[180px] break-all">
                        {p.barcode || p.sku || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {formatMoney(p.costPrice, cur)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums font-semibold whitespace-nowrap">
                        {formatMoney(p.salePrice, cur)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {margin}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap ${isLow ? 'text-amber-700 dark:text-amber-400 font-semibold' : ''}`}>
                        {p.isService ? '—' : `${formatNumber(p.stock)} ${p.unit}`}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => openEdit(p)}
                          className="text-xs font-medium underline text-slate-700 dark:text-slate-300"
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Modal Criar / Editar Produto */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-3 sm:p-5 overflow-hidden animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) {
              setModalOpen(false);
            }
          }}
        >
          <form
            noValidate
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-[960px] max-h-[90dvh] sm:max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in"
          >
            {/* Cabeçalho fixo */}
            <div className="shrink-0 px-5 py-4 sm:px-7 sm:py-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-white dark:bg-slate-900">
              <div className="min-w-0">
                <h2
                  id="product-modal-title"
                  className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  {editing ? 'Editar produto' : 'Adicionar novo produto'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {editing
                    ? 'Atualize os dados do artigo no catálogo. O stock é ajustado exclusivamente através de movimentos de inventário.'
                    : 'Registe os dados principais, preços e controlo de stock para disponibilizar o artigo na caixa.'}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela de produto"
                className="press-scale shrink-0 min-w-[40px] min-h-[40px] -mr-1.5 -mt-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Área de conteúdo com scroll vertical exclusivo */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-contain px-5 py-5 sm:px-7 sm:py-6 space-y-6">
              {saveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* SECÇÃO 1 — Informações do produto */}
              <section aria-labelledby="sec-product-info" className="space-y-4">
                <div>
                  <h3
                    id="sec-product-info"
                    className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    1. Informações do produto
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Nome visível no POS, descrição detalhada e fotografia de catálogo.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[repeat(2,minmax(0,1fr))] gap-x-5 gap-y-4">
                  <div className="md:col-span-2">
                    <label htmlFor="prd-name" className={labelCls}>
                      Nome do produto <span className="text-red-600 dark:text-red-400">*</span>
                    </label>
                    <input
                      id="prd-name"
                      required
                      maxLength={FIELD_LIMITS.name}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearFieldError('name');
                      }}
                      placeholder="Ex.: Arroz Carolino 5kg"
                      aria-invalid={Boolean(formErrors.name)}
                      className={`${inputBase} ${formErrors.name ? inputInvalid : inputValid}`}
                    />
                    {formErrors.name && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.name}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="prd-description" className={labelCls}>
                      Descrição
                    </label>
                    <textarea
                      id="prd-description"
                      rows={3}
                      maxLength={FIELD_LIMITS.notes}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Notas, especificações ou detalhes apresentados na consulta do artigo..."
                      className="w-full min-h-[84px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 dark:focus:ring-slate-100/20 dark:focus:border-slate-300 resize-y"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="prd-image" className={labelCls}>
                      Fotografia do produto (URL opcional)
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 shrink-0 overflow-hidden flex items-center justify-center">
                        {imageUrl.trim() && !imgPreviewFailed ? (
                          <img
                            src={imageUrl.trim()}
                            alt={name.trim() || 'Pré-visualização do produto'}
                            referrerPolicy="no-referrer"
                            onError={() => setImgPreviewFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <input
                        id="prd-image"
                        type="url"
                        value={imageUrl}
                        onChange={(e) => {
                          setImageUrl(e.target.value);
                          setImgPreviewFailed(false);
                          clearFieldError('imageUrl');
                        }}
                        placeholder="https://exemplo.com/imagem-do-produto.jpg"
                        aria-invalid={Boolean(formErrors.imageUrl)}
                        className={`${inputBase} flex-1 min-w-0 ${formErrors.imageUrl ? inputInvalid : inputValid}`}
                      />
                    </div>
                    {formErrors.imageUrl ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.imageUrl}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        O catálogo suporta fotografia por URL. Suporte para vídeo não está ativo nesta conta.
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2 pt-1">
                    <label
                      htmlFor="isService"
                      className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-slate-700 dark:text-slate-300"
                    >
                      <input
                        id="isService"
                        type="checkbox"
                        checked={isService}
                        onChange={(e) => setIsService(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-slate-900 dark:accent-slate-100"
                      />
                      É um serviço (não desconta stock físico)
                    </label>
                  </div>
                </div>
              </section>

              {/* SECÇÃO 2 — Identificação */}
              <section
                aria-labelledby="sec-product-id"
                className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800"
              >
                <div>
                  <h3
                    id="sec-product-id"
                    className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    2. Identificação
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Códigos de leitura rápida, categorização e unidade de venda.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[repeat(2,minmax(0,1fr))] gap-x-5 gap-y-4">
                  <div>
                    <label htmlFor="prd-barcode" className={labelCls}>
                      Código de barras
                    </label>
                    <div className="flex items-stretch gap-2">
                      <input
                        id="prd-barcode"
                        maxLength={FIELD_LIMITS.barcode}
                        value={barcode}
                        onChange={(e) => setBarcode(e.target.value)}
                        placeholder="EAN-13, Code 128 ou QR"
                        className={`${inputBase} ${inputValid} flex-1 min-w-0 font-mono`}
                      />
                      <button
                        type="button"
                        onClick={() => setScannerOpen(true)}
                        title="Ler código de barras com a câmara"
                        aria-label="Abrir scanner de código de barras com a câmara"
                        className="press-scale h-11 min-h-[44px] px-3.5 shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">Ler câmara</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="prd-sku" className={labelCls}>
                      SKU
                    </label>
                    <input
                      id="prd-sku"
                      maxLength={FIELD_LIMITS.shortCode}
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="Ex.: ARR-CAR-005"
                      className={`${inputBase} ${inputValid} font-mono`}
                    />
                  </div>

                  <div>
                    <label htmlFor="prd-category" className={labelCls}>
                      Categoria
                    </label>
                    <div className="relative">
                      <select
                        id="prd-category"
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className={`${inputBase} ${inputValid} appearance-none pr-10`}
                      >
                        <option value="">Sem categoria</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="prd-unit" className={labelCls}>
                      Unidade de medida
                    </label>
                    <div className="relative">
                      <select
                        id="prd-unit"
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        className={`${inputBase} ${inputValid} appearance-none pr-10`}
                      >
                        {Array.from(new Set([...sectorCfg.units, 'un', 'kg', 'L', 'm', 'm²', 'm³', 'serv'])).map(
                          (u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ),
                        )}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="prd-supplier" className={labelCls}>
                      Fornecedor
                    </label>
                    <div className="relative">
                      <select
                        id="prd-supplier"
                        value={supplierId}
                        onChange={(e) => setSupplierId(e.target.value)}
                        className={`${inputBase} ${inputValid} appearance-none pr-10`}
                      >
                        <option value="">Opcional</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="prd-variants" className={labelCls}>
                      Variantes (tamanho, cor, modelo)
                    </label>
                    <input
                      id="prd-variants"
                      value={variants}
                      onChange={(e) => setVariants(e.target.value)}
                      placeholder="Ex.: 5kg · Saco"
                      className={`${inputBase} ${inputValid}`}
                    />
                  </div>
                </div>
              </section>

              {/* SECÇÃO 3 — Preços e rentabilidade */}
              <section
                aria-labelledby="sec-product-pricing"
                className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800"
              >
                <div>
                  <h3
                    id="sec-product-pricing"
                    className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    3. Preços e rentabilidade
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Valores monetários em {cur} com cálculo automático da margem bruta.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[repeat(2,minmax(0,1fr))] gap-x-5 gap-y-4">
                  <div>
                    <label htmlFor="prd-cost" className={labelCls}>
                      Preço de compra
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 dark:text-slate-400 select-none">
                        {cur}
                      </span>
                      <input
                        id="prd-cost"
                        type="number"
                        min="0"
                        step="0.01"
                        value={costPrice}
                        onChange={(e) => {
                          setCostPrice(e.target.value);
                          clearFieldError('costPrice');
                        }}
                        aria-invalid={Boolean(formErrors.costPrice)}
                        className={`${inputBase} ${formErrors.costPrice ? inputInvalid : inputValid} pl-14 font-mono tabular-nums`}
                      />
                    </div>
                    {formErrors.costPrice && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.costPrice}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="prd-sale" className={labelCls}>
                      Preço de venda <span className="text-red-600 dark:text-red-400">*</span>
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 dark:text-slate-400 select-none">
                        {cur}
                      </span>
                      <input
                        id="prd-sale"
                        type="number"
                        min="0"
                        step="0.01"
                        value={salePrice}
                        onChange={(e) => {
                          setSalePrice(e.target.value);
                          clearFieldError('salePrice');
                        }}
                        aria-invalid={Boolean(formErrors.salePrice)}
                        className={`${inputBase} ${formErrors.salePrice ? inputInvalid : inputValid} pl-14 font-mono tabular-nums`}
                      />
                    </div>
                    {formErrors.salePrice && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.salePrice}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="prd-tax" className={labelCls}>
                      Imposto / IVA (%)
                    </label>
                    <input
                      id="prd-tax"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={taxRate}
                      onChange={(e) => {
                        setTaxRate(e.target.value);
                        clearFieldError('taxRate');
                      }}
                      aria-invalid={Boolean(formErrors.taxRate)}
                      className={`${inputBase} ${formErrors.taxRate ? inputInvalid : inputValid} font-mono tabular-nums`}
                    />
                    {formErrors.taxRate && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.taxRate}
                      </p>
                    )}
                  </div>

                  <div>
                    <span className={labelCls}>Margem de lucro estimada</span>
                    <div
                      className={`h-11 min-h-[44px] rounded-lg border px-3.5 flex items-center justify-between gap-3 ${
                        profitability.tone === 'negative'
                          ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                          : profitability.tone === 'positive'
                            ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span className="font-mono text-sm font-semibold tabular-nums">
                        {profitability.percentLabel}
                      </span>
                      <span className="text-xs font-mono tabular-nums truncate">
                        {profitability.tone === 'negative'
                          ? `Prejuízo ${profitability.profitLabel}`
                          : profitability.profitLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* SECÇÃO 4 — Controlo de stock */}
              <section
                aria-labelledby="sec-product-stock"
                className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800"
              >
                <div>
                  <h3
                    id="sec-product-stock"
                    className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    4. Controlo de stock
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isService
                      ? 'Artigo configurado como serviço — sem controlo de inventário físico.'
                      : editing
                        ? 'O stock atual só pode ser alterado através de um movimento de inventário.'
                        : 'Defina o stock inicial (gera movimento de entrada) e o nível mínimo de alerta.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[repeat(2,minmax(0,1fr))] gap-x-5 gap-y-4">
                  <div>
                    <label htmlFor="prd-stock" className={labelCls}>
                      {editing ? 'Stock atual' : 'Stock inicial'}
                    </label>
                    <div className="relative">
                      <input
                        id="prd-stock"
                        type="number"
                        min="0"
                        step="0.001"
                        disabled={isService || Boolean(editing)}
                        value={isService ? '0' : editing ? String(editing.stock) : stock}
                        onChange={(e) => {
                          setStock(e.target.value);
                          clearFieldError('stock');
                        }}
                        aria-invalid={Boolean(formErrors.stock)}
                        className={`${inputBase} ${formErrors.stock ? inputInvalid : inputValid} font-mono tabular-nums ${editing && !isService ? 'pr-10' : ''}`}
                      />
                      {editing && !isService && (
                        <Lock
                          className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    {formErrors.stock ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.stock}
                      </p>
                    ) : editing && !isService ? (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        Para ajustar quantidades, registe uma entrada, saída ou quebra no módulo Stock.
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label htmlFor="prd-min-stock" className={labelCls}>
                      Stock mínimo
                    </label>
                    <input
                      id="prd-min-stock"
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={isService}
                      value={minStock}
                      onChange={(e) => {
                        setMinStock(e.target.value);
                        clearFieldError('minStock');
                      }}
                      aria-invalid={Boolean(formErrors.minStock)}
                      className={`${inputBase} ${formErrors.minStock ? inputInvalid : inputValid} font-mono tabular-nums`}
                    />
                    {formErrors.minStock && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {formErrors.minStock}
                      </p>
                    )}
                  </div>

                  {activeBranch && (
                    <div>
                      <label htmlFor="prd-branch" className={labelCls}>
                        Armazém / Filial ativa
                      </label>
                      <input
                        id="prd-branch"
                        type="text"
                        readOnly
                        disabled
                        value={activeBranch.name}
                        className={`${inputBase} ${inputValid}`}
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="prd-expiry" className={labelCls}>
                      Validade (opcional)
                    </label>
                    <input
                      id="prd-expiry"
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className={`${inputBase} ${inputValid}`}
                    />
                  </div>
                </div>
              </section>

              {/* Receita / Composição (opcional) */}
              {products.length > 0 && !isService && (
                <section
                  aria-labelledby="sec-product-recipe"
                  className="space-y-3 pt-6 border-t border-slate-200 dark:border-slate-800"
                >
                  <div>
                    <h3
                      id="sec-product-recipe"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      Receita, kit ou composição (opcional)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Desconta automaticamente os componentes indicados ao registar uma venda.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1 min-w-0">
                      <select
                        value={ingId}
                        onChange={(e) => setIngId(e.target.value)}
                        aria-label="Escolher ingrediente ou componente"
                        className={`${inputBase} ${inputValid} appearance-none pr-10`}
                      >
                        <option value="">Escolher ingrediente ou componente...</option>
                        {products
                          .filter((p) => p.id !== editing?.id && !p.isService)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.unit})
                            </option>
                          ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={ingQty}
                        onChange={(e) => setIngQty(e.target.value)}
                        aria-label="Quantidade do componente"
                        className={`${inputBase} ${inputValid} w-24 font-mono tabular-nums`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const target = products.find((p) => p.id === ingId);
                          if (!target || !Number(ingQty) || Number(ingQty) <= 0) return;
                          setRecipeItems((prev) => [
                            ...prev.filter((r) => r.productId !== target.id),
                            { productId: target.id, productName: target.name, quantity: Number(ingQty) },
                          ]);
                          setIngId('');
                          setIngQty('1');
                        }}
                        className="press-scale h-11 min-h-[44px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        Juntar
                      </button>
                    </div>
                  </div>

                  {recipeItems.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                      {recipeItems.map((r) => (
                        <div key={r.productId} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="text-slate-800 dark:text-slate-200 truncate pr-3">
                            {r.productName} <span className="text-slate-400">·</span>{' '}
                            <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                              {r.quantity}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRecipeItems((prev) => prev.filter((x) => x.productId !== r.productId))
                            }
                            aria-label={`Remover ${r.productName}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Rodapé fixo */}
            <div className="shrink-0 px-5 py-3.5 sm:px-7 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 flex items-center justify-between gap-3">
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
                * Campos obrigatórios
              </span>
              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModalOpen(false)}
                  className="press-scale h-11 min-h-[44px] sm:h-10 sm:min-h-[40px] px-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="press-scale h-11 min-h-[44px] sm:h-10 sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-6 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 whitespace-nowrap flex-1 sm:flex-initial"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {busy ? 'A guardar...' : editing ? 'Guardar alterações' : 'Guardar produto'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        title="Associar código de barras ao produto"
        onClose={() => setScannerOpen(false)}
        onScan={(code) => setBarcode(code)}
      />
    </div>
  );
};
