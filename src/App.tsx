import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  CreditCard,
  FileText,
  Layers,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Receipt,
  Settings,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Truck,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import {
  auth,
  logOutUser,
  SUPER_ADMIN_EMAIL,
  testFirestoreConnection,
} from './lib/firebase';
import {
  createSaleCheckout,
  fetchAuditLogs,
  fetchCashMovements,
  fetchFiscalDocuments,
  fetchOrgCollection,
  fetchStockMovements,
  getFiscalProfile,
  getOrCreateUserProfile,
  listUserOrganizations,
  updateUserProfileFields,
} from './lib/posService';
import {
  appendSyncLog,
  cacheProductsOffline,
  getCachedProductsOffline,
  listOfflineSales,
  removeOfflineSale,
  type OfflineSaleEntry,
} from './lib/offlineDb';
import { useOnlineStatus } from './hooks/usePWA';
import { ALL_MODULES, SECTORS } from './lib/constants';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingWizard } from './components/OnboardingWizard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { DashboardView } from './components/views/DashboardView';
import { PosView } from './components/views/PosView';
import { SalesView } from './components/views/SalesView';
import { CashRegisterView } from './components/views/CashRegisterView';
import { ProductsView } from './components/views/ProductsView';
import { StockView } from './components/views/StockView';
import { PurchasesView } from './components/views/PurchasesView';
import { CustomersView } from './components/views/CustomersView';
import { FinanceReportsView } from './components/views/FinanceReportsView';
import { FiscalView } from './components/views/FiscalView';
import { SectorView } from './components/views/SectorView';
import {
  BranchesView,
  DevicesView,
  SettingsView,
  TeamView,
} from './components/views/AdminOpsViews';
import { PaymentHubView } from './components/views/PaymentHubView';
import { SuperAdminView } from './components/views/SuperAdminView';
import type {
  AppView,
  AuditLog,
  Branch,
  CashMovement,
  CashRegister,
  CashSession,
  Category,
  Customer,
  Device,
  Expense,
  FiscalDocument,
  FiscalProfile,
  Member,
  Organization,
  PaymentConfig,
  PaymentMethod,
  Product,
  PurchaseOrder,
  Sale,
  SaleItem,
  SectorRecord,
  StockMovement,
  Supplier,
  UserProfile,
} from './types/pos';
import { BreakUiToggle } from './dev/BreakUiToggle';
import {
  getBreakUiDataset,
  isBreakUiMode,
  type BreakUiMode,
} from './dev/breakUiFixtures';

const GUEST_ORG: Organization = {
  id: 'guest-demo-org',
  name: 'Mercearia Polana Central',
  ownerId: 'guest',
  sector: 'supermercado',
  currency: 'MZN',
  country: 'MZ',
  planCode: 'enterprise',
  subscriptionStatus: 'active',
  enabledModules: ALL_MODULES.map((m) => m.id),
  allowNegativeStock: false,
  maxCashierDiscountPct: 15,
  defaultTaxRate: 16,
  onboardingCompleted: true,
};

const LOGIN_ENABLED = false;

export default function App() {
  const isOnline = useOnlineStatus();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pos_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [authReady, setAuthReady] = useState(!LOGIN_ENABLED);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string>('');
  const [activeBranchId, setActiveBranchId] = useState<string>('');
  const [view, setView] = useState<AppView>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pos_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [loadingData, setLoadingData] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');

  // Tenant operational state
  const [branches, setBranches] = useState<Branch[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [sessions, setSessions] = useState<CashSession[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [fiscalProfile, setFiscalProfile] = useState<FiscalProfile | null>(null);
  const [fiscalDocs, setFiscalDocs] = useState<FiscalDocument[]>([]);
  const [sectorRecords, setSectorRecords] = useState<SectorRecord[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [paymentConfigs, setPaymentConfigs] = useState<PaymentConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [offlineSales, setOfflineSales] = useState<OfflineSaleEntry[]>([]);
  const [breakUiMode, setBreakUiMode] = useState<BreakUiMode>(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return 'real';
    const param = new URLSearchParams(window.location.search).get('data');
    return isBreakUiMode(param) ? param : 'real';
  });

  const handleBreakUiChange = useCallback((next: BreakUiMode) => {
    setBreakUiMode(next);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (next === 'real') url.searchParams.delete('data');
    else url.searchParams.set('data', next);
    window.history.replaceState({}, '', url.toString());
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('pos_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('pos_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!LOGIN_ENABLED) {
      setAuthReady(true);
      return;
    }
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u) {
        setShowAuth(false);
        try {
          const [prof, userOrgs] = await Promise.all([
            getOrCreateUserProfile(u.uid, u.displayName || '', u.email || ''),
            listUserOrganizations(u.uid),
          ]);
          setUserProfile(prof);
          setOrgs(userOrgs);
          if (prof.theme === 'dark' || prof.theme === 'light') {
            setTheme(prof.theme);
          }
          const initialOrg =
            userOrgs.find((o) => o.id === prof.activeOrgId) || userOrgs[0];
          setActiveOrgId(initialOrg?.id || '');
        } catch (err) {
          console.error(err);
          setGlobalError('Não foi possível carregar o seu perfil. Tente recarregar a página.');
        }
      } else {
        setUserProfile(null);
        setOrgs([]);
        setActiveOrgId('');
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isGuestMode = !firebaseUser;

  const activeOrg = useMemo(
    () => (firebaseUser ? orgs.find((o) => o.id === activeOrgId) || null : GUEST_ORG),
    [firebaseUser, orgs, activeOrgId],
  );

  const isSuperAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser?.email === SUPER_ADMIN_EMAIL,
  );

  const actor = useMemo(
    () => ({
      uid: firebaseUser?.uid || 'guest',
      name:
        userProfile?.displayName ||
        firebaseUser?.displayName ||
        firebaseUser?.email ||
        'Visitante (Demo)',
    }),
    [firebaseUser, userProfile],
  );

  const loadOrgData = useCallback(
    async (orgId: string) => {
      if (!orgId || !firebaseUser) return;
      setLoadingData(true);
      setGlobalError('');
      try {
        const queue = await listOfflineSales(orgId);
        setOfflineSales(queue);

        if (!navigator.onLine) {
          const cached = (await getCachedProductsOffline(orgId)) as Product[];
          if (cached.length > 0) setProducts(cached);
          setLoadingData(false);
          return;
        }

        const [
          br,
          mem,
          cat,
          prd,
          reg,
          ses,
          cm,
          sl,
          sm,
          sup,
          po,
          cus,
          exp,
          fp,
          fdocs,
          sec,
          dev,
          pcfg,
          aud,
          freshOrgs,
        ] = await Promise.all([
          fetchOrgCollection<Branch>(orgId, 'branches', 50),
          fetchOrgCollection<Member>(orgId, 'members', 100),
          fetchOrgCollection<Category>(orgId, 'categories', 100),
          fetchOrgCollection<Product>(orgId, 'products', 200),
          fetchOrgCollection<CashRegister>(orgId, 'cashRegisters', 50),
          fetchOrgCollection<CashSession>(orgId, 'cashSessions', 50, 'openedAt'),
          fetchCashMovements(orgId),
          fetchOrgCollection<Sale>(orgId, 'sales', 150, 'createdAt'),
          fetchStockMovements(orgId),
          fetchOrgCollection<Supplier>(orgId, 'suppliers', 100),
          fetchOrgCollection<PurchaseOrder>(orgId, 'purchaseOrders', 80, 'createdAt'),
          fetchOrgCollection<Customer>(orgId, 'customers', 150),
          fetchOrgCollection<Expense>(orgId, 'expenses', 100, 'createdAt'),
          getFiscalProfile(orgId),
          fetchFiscalDocuments(orgId),
          fetchOrgCollection<SectorRecord>(orgId, 'sectorRecords', 100, 'createdAt'),
          fetchOrgCollection<Device>(orgId, 'devices', 50),
          fetchOrgCollection<PaymentConfig>(orgId, 'paymentConfigs', 20),
          fetchAuditLogs(orgId),
          firebaseUser ? listUserOrganizations(firebaseUser.uid) : Promise.resolve([]),
        ]);

        setBranches(br);
        setActiveBranchId((prev) => (br.some((b) => b.id === prev) ? prev : br[0]?.id || ''));
        setMembers(mem);
        setCategories(cat);
        setProducts(prd);
        await cacheProductsOffline(orgId, prd);
        setRegisters(reg);
        setSessions(ses);
        setCashMovements(cm);
        setSales(sl);
        setStockMovements(sm);
        setSuppliers(sup);
        setPurchaseOrders(po);
        setCustomers(cus);
        setExpenses(exp);
        setFiscalProfile(fp);
        setFiscalDocs(fdocs);
        setSectorRecords(sec);
        setDevices(dev);
        setPaymentConfigs(pcfg);
        setAuditLogs(aud);
        if (freshOrgs.length > 0) setOrgs(freshOrgs);
      } catch (err) {
        console.error('Erro ao carregar dados do estabelecimento:', err);
        setGlobalError('Falha ao carregar parte dos dados. Confirme a ligação e tente novamente.');
      } finally {
        setLoadingData(false);
      }
    },
    [firebaseUser],
  );

  useEffect(() => {
    if (activeOrgId && firebaseUser) {
      void loadOrgData(activeOrgId);
    }
  }, [activeOrgId, firebaseUser, loadOrgData]);

  const breakUiDataset = useMemo(() => {
    if (import.meta.env.DEV && breakUiMode !== 'real') {
      return getBreakUiDataset(breakUiMode);
    }
    if (!firebaseUser) {
      return getBreakUiDataset('demo');
    }
    return null;
  }, [breakUiMode, firebaseUser]);

  const effectiveOrg = useMemo(() => {
    if (!activeOrg) return null;
    if (!breakUiDataset) return activeOrg;
    return { ...activeOrg, ...breakUiDataset.orgPatch };
  }, [activeOrg, breakUiDataset]);

  const effectiveBranches = breakUiDataset ? breakUiDataset.branches : branches;
  const effectiveMembers = breakUiDataset ? breakUiDataset.members : members;
  const effectiveCategories = breakUiDataset ? breakUiDataset.categories : categories;
  const effectiveProducts = breakUiDataset ? breakUiDataset.products : products;
  const effectiveRegisters = breakUiDataset ? breakUiDataset.registers : registers;
  const effectiveSessions = breakUiDataset ? breakUiDataset.sessions : sessions;
  const effectiveCashMovements = breakUiDataset ? breakUiDataset.cashMovements : cashMovements;
  const effectiveSales = breakUiDataset ? breakUiDataset.sales : sales;
  const effectiveStockMovements = breakUiDataset ? breakUiDataset.stockMovements : stockMovements;
  const effectiveSuppliers = breakUiDataset ? breakUiDataset.suppliers : suppliers;
  const effectivePurchaseOrders = breakUiDataset ? breakUiDataset.purchaseOrders : purchaseOrders;
  const effectiveCustomers = breakUiDataset ? breakUiDataset.customers : customers;
  const effectiveExpenses = breakUiDataset ? breakUiDataset.expenses : expenses;
  const effectiveFiscalProfile = breakUiDataset ? breakUiDataset.fiscalProfile : fiscalProfile;
  const effectiveFiscalDocs = breakUiDataset ? breakUiDataset.fiscalDocs : fiscalDocs;
  const effectiveSectorRecords = breakUiDataset ? breakUiDataset.sectorRecords : sectorRecords;
  const effectiveDevices = breakUiDataset ? breakUiDataset.devices : devices;
  const effectivePaymentConfigs = breakUiDataset ? breakUiDataset.paymentConfigs : paymentConfigs;
  const effectiveAuditLogs = breakUiDataset ? breakUiDataset.auditLogs : auditLogs;
  const effectiveOfflineSales = breakUiDataset ? breakUiDataset.offlineSales : offlineSales;
  const effectiveBranchId = breakUiDataset
    ? (effectiveBranches.some((b) => b.id === activeBranchId)
        ? activeBranchId
        : effectiveBranches[0]?.id || '')
    : activeBranchId;

  const activeSession = useMemo(
    () => effectiveSessions.find((s) => s.status === 'open') || null,
    [effectiveSessions],
  );

  const syncOfflineQueue = useCallback(async () => {
    if (!activeOrgId || !isOnline || !firebaseUser) return;
    const pending = await listOfflineSales(activeOrgId);
    if (pending.length === 0) return;
    let synced = 0;
    for (const entry of pending) {
      try {
        const p = entry.payload;
        await createSaleCheckout({
          orgId: activeOrgId,
          branchId: p.branchId as string | undefined,
          activeSession,
          customer: customers.find((c) => c.id === p.customerId) || null,
          items: (p.items as SaleItem[]) || [],
          discountTotal: Number(p.discountTotal) || 0,
          paymentMethod: (p.paymentMethod as PaymentMethod) || 'cash',
          paidTotal: Number(p.paidTotal) || 0,
          notes: p.notes as string | undefined,
          productsSnapshot: products,
          clientOperationId: entry.clientOperationId,
          syncedFromOffline: true,
          actor,
        });
        await removeOfflineSale(entry.clientOperationId);
        await appendSyncLog({
          orgId: activeOrgId,
          status: 'ok',
          message: `Venda offline ${entry.clientOperationId} sincronizada.`,
        });
        synced++;
      } catch (err) {
        console.error('Falha ao sincronizar venda offline:', err);
      }
    }
    if (synced > 0) {
      setSyncNotice(`${synced} venda(s) offline sincronizada(s) com segurança.`);
      await loadOrgData(activeOrgId);
    }
  }, [activeOrgId, isOnline, firebaseUser, activeSession, customers, products, actor, loadOrgData]);

  useEffect(() => {
    if (isOnline && activeOrgId && offlineSales.length > 0) {
      void syncOfflineQueue();
    }
  }, [isOnline, activeOrgId, offlineSales.length, syncOfflineQueue]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (firebaseUser && userProfile) {
      void updateUserProfileFields(firebaseUser.uid, { theme: next }, userProfile).catch(() => {});
    }
  };

  if (LOGIN_ENABLED && !authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm">
        A carregar POS UNIVERSAL...
      </div>
    );
  }

  if (LOGIN_ENABLED && !firebaseUser && showAuth) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowAuth(false)}
          className="fixed top-3 left-3 z-50 press-scale px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm backdrop-blur hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          ← Voltar ao POS sem login
        </button>
        <AuthScreen theme={theme} onToggleTheme={toggleTheme} />
      </div>
    );
  }

  if (firebaseUser && !activeOrg) {
    return (
      <OnboardingWizard
        user={{
          uid: firebaseUser.uid,
          displayName: userProfile?.displayName || firebaseUser.displayName || 'Proprietário',
          email: firebaseUser.email || '',
        }}
        onComplete={({ org, branch }) => {
          setOrgs([org]);
          setActiveOrgId(org.id);
          setActiveBranchId(branch.id);
          if (userProfile) {
            void updateUserProfileFields(
              firebaseUser.uid,
              { activeOrgId: org.id, activeBranchId: branch.id },
              userProfile,
            ).catch(() => {});
          }
          setView('pos');
        }}
      />
    );
  }

  const currentOrg = activeOrg ?? GUEST_ORG;
  const displayOrg = effectiveOrg ?? currentOrg;

  const sectorCfg = SECTORS.find((s) => s.id === currentOrg.sector) ?? SECTORS[0];
  const mod = (id: string) => currentOrg.enabledModules.includes(id);

  const navItems: { id: AppView; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: 'dashboard', label: 'Painel', icon: <LayoutDashboard className="w-4 h-4" />, show: true },
    { id: 'pos', label: 'Vendas POS', icon: <ShoppingCart className="w-4 h-4" />, show: true },
    { id: 'sales', label: 'Histórico vendas', icon: <Receipt className="w-4 h-4" />, show: true },
    { id: 'cash', label: 'Caixa', icon: <Wallet className="w-4 h-4" />, show: true },
    { id: 'products', label: 'Produtos', icon: <Package className="w-4 h-4" />, show: true },
    { id: 'stock', label: 'Stock', icon: <Layers className="w-4 h-4" />, show: mod('stock') },
    { id: 'purchases', label: 'Compras', icon: <Truck className="w-4 h-4" />, show: mod('purchases') },
    { id: 'customers', label: 'Clientes', icon: <Users className="w-4 h-4" />, show: mod('customers') },
    { id: 'sector', label: sectorCfg.specializedLabel || 'Operações setor', icon: <ShoppingBag className="w-4 h-4" />, show: mod('sector') },
    { id: 'finance', label: 'Financeiro', icon: <CreditCard className="w-4 h-4" />, show: mod('finance') },
    { id: 'reports', label: 'Relatórios', icon: <BarChart3 className="w-4 h-4" />, show: true },
    { id: 'fiscal', label: 'Fiscal AT', icon: <FileText className="w-4 h-4" />, show: mod('fiscal') },
    { id: 'team', label: 'Equipa', icon: <Users className="w-4 h-4" />, show: true },
    { id: 'branches', label: 'Filiais', icon: <Building2 className="w-4 h-4" />, show: true },
    { id: 'devices', label: 'Equipamentos', icon: <Printer className="w-4 h-4" />, show: true },
    { id: 'integrations', label: 'Pagamentos', icon: <CreditCard className="w-4 h-4" />, show: true },
    { id: 'settings', label: 'Definições', icon: <Settings className="w-4 h-4" />, show: true },
    { id: 'superadmin', label: 'Super Admin', icon: <Shield className="w-4 h-4" />, show: isSuperAdmin },
  ];

  const renderSidebarContent = (collapsed = false, isDrawer = false) => (
    <div className="flex flex-col h-full">
      <div
        className={`py-4 border-b border-slate-200 dark:border-slate-800 ${
          collapsed ? 'px-2 text-center' : isDrawer ? 'pl-4 pr-14' : 'px-4'
        }`}
      >
        {collapsed ? (
          <div
            title={`${displayOrg.name} · ${sectorCfg.label}`}
            className="w-9 h-9 mx-auto rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-display text-sm font-bold flex items-center justify-center"
          >
            {displayOrg.name.trim().charAt(0).toUpperCase() || 'P'}
          </div>
        ) : (
          <>
            <p
              title={displayOrg.name}
              className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate"
            >
              {displayOrg.name}
            </p>
            <p
              title={`${sectorCfg.label} · ${displayOrg.currency}`}
              className="text-[11px] text-slate-500 mt-0.5 truncate"
            >
              {sectorCfg.label} · {displayOrg.currency}
            </p>
          </>
        )}
      </div>

      {!collapsed && effectiveBranches.length > 1 && (
        <div className="px-3 pt-3">
          <select
            value={effectiveBranchId}
            onChange={(e) => setActiveBranchId(e.target.value)}
            aria-label="Selecionar filial ativa"
            className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            {effectiveBranches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      )}

      <nav className={`flex-1 overflow-y-auto scroll-contain py-3 space-y-0.5 ${collapsed ? 'px-2' : 'px-2.5'}`}>
        {navItems
          .filter((i) => i.show)
          .map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setView(item.id);
                setSidebarOpen(false);
              }}
              title={collapsed ? item.label : undefined}
              aria-label={item.label}
              aria-current={view === item.id ? 'page' : undefined}
              className={`press-scale w-full flex items-center rounded-lg text-xs font-medium whitespace-nowrap ${
                collapsed
                  ? 'justify-center px-0 min-h-[40px] py-2'
                  : 'gap-2.5 px-3 min-h-[44px] lg:min-h-[38px] py-2'
              } ${
                view === item.id
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="shrink-0">{item.icon}</span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          ))}
      </nav>

      <div className={`border-t border-slate-200 dark:border-slate-800 space-y-2 ${collapsed ? 'p-2' : 'p-3'}`}>
        {!collapsed && (
          <div className="px-2">
            <p title={LOGIN_ENABLED && !isGuestMode ? actor.name : 'Operador'} className="text-xs font-medium truncate text-slate-800 dark:text-slate-200">
              {LOGIN_ENABLED && !isGuestMode ? actor.name : 'Operador'}
            </p>
            <p
              title={!LOGIN_ENABLED ? 'Acesso direto ativo' : isGuestMode ? 'Acesso direto sem login' : firebaseUser?.email || undefined}
              className="text-[11px] text-slate-500 truncate"
            >
              {!LOGIN_ENABLED ? 'Acesso direto ativo' : isGuestMode ? 'Modo demonstração local' : firebaseUser?.email}
            </p>
          </div>
        )}
        {LOGIN_ENABLED && (isGuestMode ? (
          <button
            onClick={() => {
              setSidebarOpen(false);
              setShowAuth(true);
            }}
            title={collapsed ? 'Entrar na conta' : undefined}
            aria-label="Entrar na conta"
            className={`w-full flex items-center rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 ${
              collapsed ? 'justify-center px-0 min-h-[40px] py-2' : 'gap-2 px-3 min-h-[40px] py-2'
            }`}
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Entrar / Conta</span>}
          </button>
        ) : (
          <button
            onClick={() => void logOutUser()}
            title={collapsed ? 'Terminar sessão' : undefined}
            aria-label="Terminar sessão"
            className={`w-full flex items-center rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 ${
              collapsed ? 'justify-center px-0 min-h-[40px] py-2' : 'gap-2 px-3 min-h-[40px] py-2'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Terminar sessão</span>}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar (collapsible rail) */}
      <aside
        className={`hidden lg:block shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-dvh transition-[width] duration-200 ease-out no-print ${
          sidebarCollapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed, false)}
      </aside>

      {/* Mobile / Tablet Sidebar Drawer */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-950/60 flex animate-backdrop-in scroll-contain">
          <aside className="w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full relative shadow-xl animate-drawer-left scroll-contain">
            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Fechar menu"
              className="press-scale absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent(false, true)}
          </aside>
          <div className="flex-1" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 h-14 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden press-scale min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              title={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              className="hidden lg:flex press-scale min-w-[36px] min-h-[36px] -ml-1.5 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <span className="font-display text-sm font-semibold truncate">
              {navItems.find((n) => n.id === view)?.label || 'POS UNIVERSAL'}
            </span>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                <WifiOff className="w-3.5 h-3.5" />
                Offline
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
              className="press-scale min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-7 py-5 sm:py-6 max-w-[1600px] w-full mx-auto pb-[max(6rem,env(safe-area-inset-bottom))] lg:pb-10">
          {globalError && (
            <div className="animate-banner-in mb-4 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200 flex justify-between items-center gap-3">
              <span>{globalError}</span>
              <button onClick={() => setGlobalError('')} aria-label="Fechar erro"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
          {syncNotice && (
            <div className="animate-banner-in mb-4 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 flex justify-between items-center gap-3">
              <span>{syncNotice}</span>
              <button onClick={() => setSyncNotice('')} aria-label="Fechar aviso"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
          {currentOrg.subscriptionStatus === 'suspended' && view !== 'superadmin' && (
            <div className="mb-4 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-900 dark:text-red-200">
              A subscrição deste estabelecimento encontra-se suspensa. Os seus dados históricos permanecem preservados. Contacte o suporte para reativação.
            </div>
          )}
          {LOGIN_ENABLED && isGuestMode && (
            <div className="mb-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2 no-print">
              <span>
                Acesso direto sem login ativo — a mostrar dados locais de demonstração para testes.
              </span>
              <button
                type="button"
                onClick={() => setShowAuth(true)}
                className="font-semibold text-slate-900 dark:text-slate-100 underline whitespace-nowrap"
              >
                Entrar na nuvem
              </button>
            </div>
          )}

          {loadingData && products.length === 0 && sales.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
              ))}
            </div>
          ) : (
            <div key={view} className="animate-view-in">
              {view === 'dashboard' && (
                <DashboardView
                  org={displayOrg}
                  sales={effectiveSales}
                  products={effectiveProducts}
                  expenses={effectiveExpenses}
                  cashSessions={effectiveSessions}
                  offlineCount={effectiveOfflineSales.length}
                  onNavigate={setView}
                />
              )}
              {view === 'pos' && (
                <PosView
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  products={effectiveProducts}
                  categories={effectiveCategories}
                  customers={effectiveCustomers}
                  sales={effectiveSales}
                  activeSession={activeSession}
                  paymentConfigs={effectivePaymentConfigs}
                  isOnline={isOnline}
                  actor={actor}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                  onOpenCashPrompt={() => setView('cash')}
                />
              )}
              {view === 'sales' && (
                <SalesView
                  org={displayOrg}
                  sales={effectiveSales}
                  products={effectiveProducts}
                  offlineSales={effectiveOfflineSales}
                  actor={actor}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                  onSyncOffline={syncOfflineQueue}
                />
              )}
              {view === 'cash' && (
                <CashRegisterView
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  registers={effectiveRegisters}
                  sessions={effectiveSessions}
                  movements={effectiveCashMovements}
                  actor={actor}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'products' && (
                <ProductsView
                  org={displayOrg}
                  products={effectiveProducts}
                  categories={effectiveCategories}
                  suppliers={effectiveSuppliers}
                  branches={effectiveBranches}
                  activeBranchId={effectiveBranchId}
                  actor={actor}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'stock' && (
                <StockView
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  products={effectiveProducts}
                  movements={effectiveStockMovements}
                  actor={actor}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'purchases' && (
                <PurchasesView
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  suppliers={effectiveSuppliers}
                  purchaseOrders={effectivePurchaseOrders}
                  products={effectiveProducts}
                  actor={actor}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'customers' && (
                <CustomersView
                  org={displayOrg}
                  customers={effectiveCustomers}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'sector' && (
                <SectorView
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  records={effectiveSectorRecords}
                  actorUid={actor.uid}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {(view === 'finance' || view === 'reports') && (
                <FinanceReportsView
                  mode={view}
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  sales={effectiveSales}
                  expenses={effectiveExpenses}
                  actorUid={actor.uid}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'fiscal' && (
                <FiscalView
                  org={displayOrg}
                  profile={effectiveFiscalProfile}
                  documents={effectiveFiscalDocs}
                  sales={effectiveSales}
                  actorUid={actor.uid}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'team' && (
                <TeamView
                  org={displayOrg}
                  members={effectiveMembers}
                  branches={effectiveBranches}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'branches' && (
                <BranchesView
                  org={displayOrg}
                  branches={effectiveBranches}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'devices' && (
                <DevicesView
                  org={displayOrg}
                  devices={effectiveDevices}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'integrations' && (
                <PaymentHubView
                  org={displayOrg}
                  branchId={effectiveBranchId}
                  sales={effectiveSales}
                  onRefreshOrg={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'settings' && (
                <SettingsView
                  org={displayOrg}
                  auditLogs={effectiveAuditLogs}
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  onRefresh={() => loadOrgData(currentOrg.id)}
                />
              )}
              {view === 'superadmin' && isSuperAdmin && <SuperAdminView />}
            </div>
          )}
        </main>
      </div>
      {import.meta.env.DEV && (
        <BreakUiToggle mode={breakUiMode} onChange={handleBreakUiChange} />
      )}
    </div>
  );
}
