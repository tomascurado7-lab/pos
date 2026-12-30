import React, { useMemo, useState } from 'react';
import {
  Camera,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { BarcodeScannerModal } from '../BarcodeScannerModal';
import { formatMoney, formatNumber, makeId, PAYMENT_METHODS, pluralize } from '../../lib/constants';
import { createSaleCheckout } from '../../lib/posService';
import { paymentHubApi, type HubMethodType } from '../../lib/paymentHubApi';
import { enqueueOfflineSale } from '../../lib/offlineDb';
import type {
  CashSession,
  Category,
  Customer,
  Organization,
  PaymentConfig,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
} from '../../types/pos';

interface PosViewProps {
  org: Organization;
  branchId?: string;
  products: Product[];
  categories: Category[];
  customers: Customer[];
  sales: Sale[];
  activeSession: CashSession | null;
  paymentConfigs: PaymentConfig[];
  isOnline: boolean;
  actor: { uid: string; name: string };
  onRefresh: () => Promise<void>;
  onOpenCashPrompt: () => void;
}

export const PosView: React.FC<PosViewProps> = ({
  org,
  branchId,
  products,
  categories,
  customers,
  sales,
  activeSession,
  paymentConfigs,
  isOnline,
  actor,
  onRefresh,
  onOpenCashPrompt,
}) => {
  const cur = org.currency || 'MZN';
  const maxDiscountPct = org.maxCashierDiscountPct ?? 10;

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [discountInput, setDiscountInput] = useState('0');
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidInput, setPaidInput] = useState('');
  const [splitMode, setSplitMode] = useState(false);
  const [splitRows, setSplitRows] = useState<Array<{ id: string; method: HubMethodType; amount: string; phone: string }>>([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const [suspendedOpen, setSuspendedOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(48);

  const suspendedSales = useMemo(
    () => sales.filter((s) => s.status === 'suspended'),
    [sales],
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCat]);

  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    [cart],
  );
  const rawDiscount = Math.max(0, Number(discountInput) || 0);
  const maxAllowedDiscount = (subtotal * maxDiscountPct) / 100;
  const discountTotal = Math.min(rawDiscount, maxAllowedDiscount);
  const total = Math.max(0, Number((subtotal - discountTotal).toFixed(2)));

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;

  const addToCart = (product: Product) => {
    setFeedback(null);
    if (!product.isService && !org.allowNegativeStock && product.stock <= 0) {
      setFeedback({ kind: 'error', text: `"${product.name}" está sem stock disponível.` });
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx >= 0) {
        const nextQty = prev[idx].quantity + 1;
        if (!product.isService && !org.allowNegativeStock && nextQty > product.stock) {
          setFeedback({ kind: 'warn', text: `Stock máximo disponível de "${product.name}": ${product.stock} ${product.unit}.` });
          return prev;
        }
        return prev.map((it, i) =>
          i === idx
            ? { ...it, quantity: nextQty, lineTotal: Number((nextQty * it.unitPrice).toFixed(2)) }
            : it,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          unit: product.unit,
          quantity: 1,
          unitPrice: product.salePrice,
          unitCost: product.costPrice,
          discount: 0,
          taxRate: product.taxRate,
          lineTotal: product.salePrice,
        },
      ];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    setCart((prev) =>
      prev
        .map((it) => {
          if (it.productId !== productId) return it;
          const next = Number((it.quantity + delta).toFixed(3));
          if (next <= 0) return null;
          if (prod && !prod.isService && !org.allowNegativeStock && next > prod.stock) {
            setFeedback({ kind: 'warn', text: `Stock disponível limitado a ${prod.stock} ${prod.unit}.` });
            return it;
          }
          return { ...it, quantity: next, lineTotal: Number((next * it.unitPrice).toFixed(2)) };
        })
        .filter((x): x is SaleItem => x !== null),
    );
  };

  const handleBarcodeMatch = (code: string) => {
    const norm = code.trim().toLowerCase();
    const found = products.find(
      (p) =>
        p.active &&
        ((p.barcode || '').toLowerCase() === norm || (p.sku || '').toLowerCase() === norm),
    );
    if (found) {
      addToCart(found);
      setFeedback({ kind: 'ok', text: `Adicionado ao carrinho: ${found.name}` });
    } else {
      setSearch(code);
      setFeedback({ kind: 'warn', text: `Nenhum produto encontrado para o código "${code}".` });
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      const norm = search.trim().toLowerCase();
      const exact = products.find(
        (p) =>
          p.active &&
          ((p.barcode || '').toLowerCase() === norm || (p.sku || '').toLowerCase() === norm),
      );
      if (exact) {
        e.preventDefault();
        addToCart(exact);
        setSearch('');
      }
    }
  };

  const handleSuspend = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      await createSaleCheckout({
        orgId: org.id,
        branchId,
        activeSession,
        customer: selectedCustomer,
        items: cart,
        discountTotal,
        paymentMethod: 'cash',
        paidTotal: 0,
        status: 'suspended',
        notes,
        productsSnapshot: products,
        actor,
      });
      setCart([]);
      setNotes('');
      setDiscountInput('0');
      setFeedback({ kind: 'ok', text: 'Venda suspensa com sucesso.' });
      await onRefresh();
    } catch {
      setFeedback({ kind: 'error', text: 'Não foi possível suspender a venda.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteSale = async () => {
    if (cart.length === 0) return;

    const effectiveAllocations: Array<{ method: HubMethodType; amount: number; customerPhone?: string }> = splitMode
      ? splitRows
          .map((r) => ({
            method: r.method,
            amount: Math.max(0, Number(r.amount) || 0),
            customerPhone: r.phone.trim() || undefined,
          }))
          .filter((a) => a.amount > 0)
      : [
          {
            method: (paymentMethod === 'mixed' ? 'cash' : paymentMethod) as HubMethodType,
            amount:
              paymentMethod === 'credit'
                ? total
                : paidInput.trim() === ''
                  ? total
                  : Math.max(0, Number(paidInput) || 0),
            customerPhone: customerPhone.trim() || undefined,
          },
        ];

    if (effectiveAllocations.length === 0) {
      setFeedback({ kind: 'warn', text: 'Indique pelo menos uma parcela de pagamento válida.' });
      return;
    }

    const allocatedSum = effectiveAllocations.reduce((s, a) => s + a.amount, 0);
    const paidAmount = splitMode
      ? effectiveAllocations
          .filter((a) => a.method !== 'credit')
          .reduce((s, a) => s + a.amount, 0)
      : paymentMethod === 'credit'
        ? 0
        : allocatedSum;

    const saleMethod: PaymentMethod = splitMode && effectiveAllocations.length > 1 ? 'mixed' : (effectiveAllocations[0].method as PaymentMethod);
    const clientOpId = makeId('op');
    setBusy(true);
    setFeedback(null);

    if (!isOnline) {
      await enqueueOfflineSale({
        clientOperationId: clientOpId,
        orgId: org.id,
        createdAtIso: new Date().toISOString(),
        status: 'pending',
        payload: {
          branchId,
          sessionId: activeSession?.id,
          customerId: selectedCustomer?.id,
          customerName: selectedCustomer?.name,
          items: cart,
          discountTotal,
          paymentMethod: saleMethod,
          paidTotal: Math.min(paidAmount, total),
          notes,
        },
      });
      setCart([]);
      setDiscountInput('0');
      setNotes('');
      setPaidInput('');
      setSplitMode(false);
      setSplitRows([]);
      setCustomerPhone('');
      setCheckoutOpen(false);
      setMobileCartOpen(false);
      setBusy(false);
      setFeedback({
        kind: 'warn',
        text: 'Sem internet: cobranças API não foram iniciadas. Venda guardada localmente (IndexedDB) e operações eletrónicas ficam pendentes de verificação.',
      });
      return;
    }

    try {
      const cashOnlyPaid = effectiveAllocations
        .filter((a) => a.method === 'cash')
        .reduce((s, a) => s + a.amount, 0);
      const created = await createSaleCheckout({
        orgId: org.id,
        branchId,
        activeSession,
        customer: selectedCustomer,
        items: cart,
        discountTotal,
        paymentMethod: saleMethod,
        // Physical cash drawer only tracks confirmed cash, never M-Pesa/e-Mola/mKesh/bank!
        paidTotal: Math.min(cashOnlyPaid, total),
        cashDrawerAmount: Math.min(cashOnlyPaid, total),
        notes,
        productsSnapshot: products,
        clientOperationId: clientOpId,
        actor,
      });

      // Register allocations in BYO Payment Gateway backend (never fails the sale record)
      let hubNote = '';
      try {
        const hubRes = await paymentHubApi.createSalePayments(org.id, {
          saleId: created.id,
          saleReceiptNumber: created.receiptNumber,
          branchId,
          currency: cur,
          isOffline: false,
          allocations: effectiveAllocations.map((a, idx) => ({
            method: a.method,
            amount: Math.min(a.amount, total),
            customerPhone: a.customerPhone,
            idempotencyKey: `${clientOpId}-${idx}`,
          })),
        });
        const pendingElec = hubRes.intents.filter((i) => i.status === 'pending' || i.status === 'under_review');
        if (pendingElec.length > 0) {
          hubNote = ` · ${pendingElec.length} pagamento(s) eletrónico(s) pendente(s) de confirmação no servidor.`;
        }
      } catch {
        hubNote = ' · Aviso: não foi possível sincronizar o hub de pagamentos agora.';
      }

      const change = saleMethod === 'cash' && paidAmount > total ? paidAmount - total : 0;
      const balanceRemaining = Math.max(0, total - Math.min(paidAmount, total));
      setCart([]);
      setDiscountInput('0');
      setNotes('');
      setPaidInput('');
      setSplitMode(false);
      setSplitRows([]);
      setCustomerPhone('');
      setCustomerId('');
      setCheckoutOpen(false);
      setMobileCartOpen(false);
      setFeedback({
        kind: hubNote ? 'warn' : 'ok',
        text: `Venda ${created.receiptNumber} registada${change > 0 ? ` · Troco: ${formatMoney(change, cur)}` : ''}${balanceRemaining > 0.01 ? ` · Saldo pendente: ${formatMoney(balanceRemaining, cur)}` : ''}${hubNote}`,
      });
      await onRefresh();
    } catch {
      setFeedback({ kind: 'error', text: 'Erro ao gravar venda. Verifique a ligação e o estado da caixa.' });
    } finally {
      setBusy(false);
    }
  };

  const selectedMethodCfg = PAYMENT_METHODS.find((m) => m.id === paymentMethod);
  const savedProviderCfg = paymentConfigs.find((c) => c.provider === paymentMethod);
  const providerPending =
    selectedMethodCfg?.requiresExternalConfirmation &&
    (savedProviderCfg?.status ?? selectedMethodCfg.defaultStatus) === 'pending_credentials';

  const cartPanel = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Carrinho ({cart.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          <p className="text-xs text-slate-500">
            {activeSession ? `Caixa: ${activeSession.registerName}` : 'Sem sessão de caixa aberta'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {suspendedSales.length > 0 && (
            <button
              onClick={() => setSuspendedOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              {suspendedSales.length}
            </button>
          )}
          <button
            onClick={() => setMobileCartOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Fechar carrinho"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroll-contain px-4 py-3 space-y-2.5">
        {cart.length === 0 ? (
          <div className="py-12 text-center">
            <ShoppingCart className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" aria-hidden="true" />
            <p className="mt-2 text-xs text-slate-500">
              Toque num produto ou digitalize o código de barras para iniciar a venda.
            </p>
          </div>
        ) : (
          cart.map((item) => (
            <div
              key={item.productId}
              className="pb-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {item.productName}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {formatMoney(item.unitPrice, cur)} / {item.unit}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => updateQty(item.productId, -1)}
                  className="press-scale w-9 h-9 lg:w-7 lg:h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={`Diminuir quantidade de ${item.productName}`}
                >
                  <Minus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                </button>
                <span className="w-7 text-center font-mono text-xs tabular-nums font-medium">
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQty(item.productId, 1)}
                  className="press-scale w-9 h-9 lg:w-7 lg:h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={`Aumentar quantidade de ${item.productName}`}
                >
                  <Plus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                </button>
                <button
                  onClick={() => setCart((prev) => prev.filter((x) => x.productId !== item.productId))}
                  className="press-scale p-2 lg:p-1.5 text-slate-400 hover:text-red-600"
                  aria-label={`Remover ${item.productName}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-900/80">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            <option value="">Consumidor Final</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="0.01"
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
            placeholder={`Desc. máx ${maxDiscountPct}%`}
            title={`Desconto máximo autorizado: ${maxDiscountPct}%`}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums"
          />
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{formatMoney(subtotal, cur)}</span>
          </div>
          {rawDiscount > 0 && (
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Desconto {rawDiscount > maxAllowedDiscount ? `(limitado a ${maxDiscountPct}%)` : ''}</span>
              <span className="font-mono tabular-nums">- {formatMoney(discountTotal, cur)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-slate-900 dark:text-slate-50 pt-1 border-t border-slate-200 dark:border-slate-800">
            <span>Total</span>
            <span className="font-mono tabular-nums">{formatMoney(total, cur)}</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => void handleSuspend()}
            disabled={cart.length === 0 || busy || !isOnline}
            className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            title="Suspender venda"
          >
            <PauseCircle className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setPaidInput(String(total));
              setCheckoutOpen(true);
            }}
            disabled={cart.length === 0 || busy}
            className="press-scale flex-1 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            Pagar · {formatMoney(total, cur)}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {!activeSession && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <span>Nenhuma sessão de caixa aberta. Abra o caixa para conciliação automática de valores em dinheiro.</span>
          <button onClick={onOpenCashPrompt} className="font-semibold underline whitespace-nowrap">
            Abrir caixa agora
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`animate-banner-in rounded-lg px-4 py-2.5 text-xs flex items-center justify-between gap-3 border ${
            feedback.kind === 'ok'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              : feedback.kind === 'warn'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} aria-label="Fechar aviso">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-start">
        <div className="min-w-0 lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Pesquisar produto, SKU ou código de barras..."
                className="w-full h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              />
            </div>
            <button
              onClick={() => setScannerOpen(true)}
              aria-label="Abrir scanner de código de barras"
              className="press-scale inline-flex items-center justify-center gap-2 h-11 px-3.5 sm:px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4" />
              <span className="hidden sm:inline">Scanner</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-subtle pb-1">
            <button
              onClick={() => setSelectedCat('all')}
              className={`px-3 min-h-[36px] py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedCat === 'all'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              Todos ({products.filter((p) => p.active).length})
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCat(c.id)}
                className={`px-3 min-h-[36px] py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCat === c.id
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Nenhum produto encontrado
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Adicione produtos no menu Produtos ou limpe os filtros de pesquisa.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {filteredProducts.slice(0, visibleCount).map((p) => {
                  const outOfStock = !p.isService && p.stock <= 0;
                  const metaLabel = p.categoryName || p.sku || p.unit;
                  return (
                    <button
                      key={p.id}
                      onClick={() => addToCart(p)}
                      className={`press-scale min-w-0 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-slate-400 dark:hover:border-slate-600 flex flex-col justify-between min-h-[118px] ${
                        outOfStock && !org.allowNegativeStock ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p title={metaLabel} className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {metaLabel}
                        </p>
                        <h3 className="mt-1 text-sm leading-snug font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
                          {p.name}
                        </h3>
                      </div>
                      <div className="mt-3 flex flex-wrap items-end justify-between gap-1.5">
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50 whitespace-nowrap">
                          {formatMoney(p.salePrice, cur)}
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums whitespace-nowrap ${
                            outOfStock ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
                          }`}
                        >
                          {p.isService ? 'Serviço' : `${formatNumber(p.stock)} ${p.unit}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {filteredProducts.length > visibleCount && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 48)}
                    className="press-scale min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Mostrar mais ({formatNumber(filteredProducts.length - visibleCount, 0)} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden sticky top-[4.5rem] h-[calc(100dvh-6rem)] min-w-0">
          {cartPanel}
        </aside>
      </div>

      {/* Mobile Cart FAB */}
      <div className="lg:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 z-30">
        <button
          onClick={() => setMobileCartOpen(true)}
          className="press-scale w-full min-h-[48px] py-3 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-lg flex items-center justify-between text-sm font-semibold"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingCart className="w-4 h-4" />
            Carrinho ({cart.reduce((s, i) => s + i.quantity, 0)})
          </span>
          <span className="font-mono tabular-nums">{formatMoney(total, cur)}</span>
        </button>
      </div>

      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-950/60 flex justify-end animate-backdrop-in scroll-contain">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 h-full shadow-xl animate-drawer-right scroll-contain">
            {cartPanel}
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <div className="w-full max-w-lg max-h-[90dvh] sm:max-h-[85vh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold">Finalizar pagamento</h3>
              <button
                onClick={() => setCheckoutOpen(false)}
                aria-label="Fechar pagamento"
                className="press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-contain p-5 space-y-4">
              <div className="text-center py-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">Total a pagar</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{formatMoney(total, cur)}</p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Modo de liquidação
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !splitMode;
                    setSplitMode(next);
                    if (next && splitRows.length === 0) {
                      const half = Number((total / 2).toFixed(2));
                      setSplitRows([
                        { id: makeId('sp'), method: 'cash', amount: String(half), phone: '' },
                        { id: makeId('sp'), method: 'mpesa', amount: String(Number((total - half).toFixed(2))), phone: '' },
                      ]);
                    }
                  }}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 underline"
                >
                  {splitMode ? 'Usar método único' : 'Dividir pagamento (misto)'}
                </button>
              </div>

              {!splitMode ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                      Método de pagamento
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {PAYMENT_METHODS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMethod(m.id)}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                            paymentMethod === m.id
                              ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {providerPending && (
                    <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                      Fornecedor {selectedMethodCfg?.label} ainda sem conexão verificada no Hub de Pagamentos. A transação ficará pendente de confirmação no servidor.
                    </div>
                  )}

                  {(paymentMethod === 'mpesa' || paymentMethod === 'emola' || paymentMethod === 'mkesh') && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Telemóvel do cliente ({selectedMethodCfg?.label})
                      </label>
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Ex: 25884XXXXXXX"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  )}

                  {paymentMethod !== 'credit' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Valor recebido / parcial ({cur})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={paidInput}
                        onChange={(e) => setPaidInput(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums"
                      />
                      {paymentMethod === 'cash' && Number(paidInput) > total && (
                        <p className="mt-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400">
                          Troco a devolver: {formatMoney(Number(paidInput) - total, cur)}
                        </p>
                      )}
                      {Number(paidInput) > 0 && Number(paidInput) < total && (
                        <p className="mt-1.5 text-xs font-mono text-amber-700 dark:text-amber-400">
                          Pagamento parcial · Saldo pendente: {formatMoney(total - Number(paidInput), cur)}
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2.5">
                  {splitRows.map((row, idx) => (
                    <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_40px] gap-2 items-center">
                      <select
                        value={row.method}
                        onChange={(e) =>
                          setSplitRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, method: e.target.value as HubMethodType } : r)),
                          )
                        }
                        className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                      >
                        <option value="cash">Dinheiro</option>
                        <option value="mpesa">M-Pesa</option>
                        <option value="emola">e-Mola</option>
                        <option value="mkesh">mKesh</option>
                        <option value="card">Cartão / TPA</option>
                        <option value="transfer">Transferência</option>
                        <option value="credit">Crédito</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.amount}
                        onChange={(e) =>
                          setSplitRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, amount: e.target.value } : r)),
                          )
                        }
                        className="min-w-0 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setSplitRows((prev) => prev.filter((r) => r.id !== row.id))}
                        disabled={splitRows.length <= 1}
                        aria-label={`Remover parcela ${idx + 1}`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSplitRows((prev) => [...prev, { id: makeId('sp'), method: 'mpesa', amount: '0', phone: '' }])
                      }
                      className="text-slate-700 dark:text-slate-300 font-medium underline"
                    >
                      + Adicionar método
                    </button>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      Alocado: {formatMoney(splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0), cur)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Referência de transferência ou pedido"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 shrink-0 flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="sm:w-auto w-full min-h-[44px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                onClick={() => void handleCompleteSale()}
                disabled={busy}
                className="press-scale flex-1 min-h-[44px] py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy
                  ? 'A registar...'
                  : !isOnline
                    ? 'Guardar venda offline'
                    : paymentMethod === 'credit'
                      ? 'Registar venda a crédito'
                      : 'Confirmar venda'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspended sales recovery modal */}
      {suspendedOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 animate-backdrop-in scroll-contain">
          <div className="w-full max-w-md max-h-[85vh] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold">Vendas suspensas</h3>
              <button
                onClick={() => setSuspendedOpen(false)}
                aria-label="Fechar vendas suspensas"
                className="press-scale min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 min-h-0 px-5 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto scroll-contain">
              {suspendedSales.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p title={s.receiptNumber} className="text-sm font-medium font-mono truncate">{s.receiptNumber}</p>
                    <p title={s.customerName} className="text-xs text-slate-500 truncate">{[s.customerName, pluralize(s.items.length, 'item', 'itens'), formatMoney(s.total, cur)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <button
                    onClick={() => {
                      setCart(s.items);
                      setNotes(s.notes || '');
                      setSuspendedOpen(false);
                    }}
                    className="press-scale shrink-0 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  >
                    Recuperar
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeMatch}
      />
    </div>
  );
};
