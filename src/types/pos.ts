export type UserRole =
  | 'owner'
  | 'manager'
  | 'cashier'
  | 'attendant'
  | 'stock_manager'
  | 'buyer'
  | 'accountant'
  | 'supervisor'
  | 'kitchen';

export type PlanCode = 'starter' | 'professional' | 'business' | 'enterprise';
export type SubscriptionStatus = 'trial' | 'active' | 'suspended' | 'cancelled';

export type PaymentMethod =
  | 'cash'
  | 'mpesa'
  | 'emola'
  | 'mkesh'
  | 'card'
  | 'transfer'
  | 'mixed'
  | 'credit';

export type PaymentStatus =
  | 'paid'
  | 'pending_confirmation'
  | 'partial'
  | 'credit'
  | 'refunded';

export type SaleStatus = 'completed' | 'suspended' | 'partial' | 'credit' | 'refunded';

export type StockMovementType =
  | 'in'
  | 'sale'
  | 'return'
  | 'purchase'
  | 'transfer'
  | 'inventory'
  | 'adjustment'
  | 'loss'
  | 'damage'
  | 'internal_use'
  | 'production'
  | 'waste';

export type FiscalDocType =
  | 'fatura'
  | 'fatura_recibo'
  | 'recibo'
  | 'nota_credito'
  | 'nota_debito'
  | 'guia_remessa';

export type DeviceType =
  | 'thermal_printer'
  | 'a4_printer'
  | 'bluetooth_scanner'
  | 'usb_scanner'
  | 'cash_drawer'
  | 'scale'
  | 'payment_terminal';

export type DeviceStatus = 'unconfigured' | 'connected' | 'disconnected' | 'error' | 'incompatible';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  activeOrgId?: string;
  activeBranchId?: string;
  theme: 'light' | 'dark';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaaSPlan {
  id: string;
  code: PlanCode;
  name: string;
  monthlyPriceMzn: number;
  maxBranches: number;
  maxTerminals: number;
  maxUsers: number;
  features: string[];
  active: boolean;
  updatedAt?: unknown;
}

export interface Organization {
  id: string;
  name: string;
  ownerId: string;
  ownerEmail?: string;
  sector: string;
  currency: string;
  country: string;
  city?: string;
  phone?: string;
  nuit?: string;
  planCode: PlanCode;
  subscriptionStatus: SubscriptionStatus;
  enabledModules: string[];
  accentColor?: string;
  allowNegativeStock?: boolean;
  maxCashierDiscountPct?: number;
  defaultTaxRate?: number;
  onboardingCompleted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Member {
  id: string;
  uid?: string;
  displayName: string;
  email?: string;
  role: UserRole;
  permissions: string[];
  branchId?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
  warehouseName?: string;
  schedule?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  sortOrder?: number;
  createdAt?: unknown;
}

export interface RecipeItem {
  productId: string;
  productName: string;
  quantity: number;
}

export interface Product {
  id: string;
  name: string;
  sku?: string;
  barcode?: string;
  categoryId?: string;
  categoryName?: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStock: number;
  taxRate: number;
  description?: string;
  supplierId?: string;
  variants?: string;
  expiryDate?: string;
  serialNumber?: string;
  isService?: boolean;
  imageUrl?: string;
  recipeItems?: RecipeItem[];
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CashRegister {
  id: string;
  name: string;
  code: string;
  branchId?: string;
  activeSessionId?: string;
  status: 'closed' | 'open';
  createdAt?: unknown;
}

export interface CashSession {
  id: string;
  registerId: string;
  registerName: string;
  branchId?: string;
  openedByUid: string;
  openedByName?: string;
  openingFloat: number;
  cashSales?: number;
  cashIn?: number;
  cashOut?: number;
  expectedCash: number;
  countedCash?: number;
  difference?: number;
  differenceReason?: string;
  status: 'open' | 'closed';
  openedAt?: unknown;
  closedAt?: unknown;
  updatedAt?: unknown;
}

export interface CashMovement {
  id: string;
  sessionId: string;
  type: 'in' | 'out' | 'expense' | 'withdrawal';
  amount: number;
  reason: string;
  createdByUid: string;
  createdByName?: string;
  createdAt?: unknown;
}

export interface SaleItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discount: number;
  taxRate: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  clientOperationId: string;
  branchId?: string;
  sessionId?: string;
  customerId?: string;
  customerName?: string;
  cashierUid: string;
  cashierName?: string;
  items: SaleItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  paidTotal: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: SaleStatus;
  notes?: string;
  syncedFromOffline?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  branchId?: string;
  type: StockMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  unitCost?: number;
  referenceId?: string;
  reason?: string;
  createdByUid: string;
  createdByName?: string;
  createdAt?: unknown;
}

export interface Supplier {
  id: string;
  name: string;
  nuit?: string;
  phone?: string;
  email?: string;
  address?: string;
  balance: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  number: string;
  supplierId: string;
  supplierName?: string;
  branchId?: string;
  status: 'draft' | 'ordered' | 'received' | 'cancelled';
  items: PurchaseOrderItem[];
  total: number;
  paidAmount: number;
  notes?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  nuit?: string;
  address?: string;
  points: number;
  tier: 'bronze' | 'silver' | 'gold' | 'vip';
  creditBalance: number;
  totalSpent: number;
  consentMarketing: boolean;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  category: string;
  description: string;
  amount: number;
  status: 'paid' | 'pending';
  dueDate?: string;
  paymentMethod?: string;
  branchId?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FiscalDocument {
  id: string;
  docType: FiscalDocType;
  series: string;
  number: string;
  saleId?: string;
  customerName?: string;
  customerNuit?: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  certificationStatus: 'pending_validation';
  reason?: string;
  issuedByUid: string;
  createdAt?: unknown;
}

export interface FiscalProfile {
  legalName?: string;
  nuit?: string;
  taxRegime: 'geral' | 'simplificado' | 'isento';
  ivaRate: number;
  seriesPrefix: string;
  certificationState: 'pending_validation';
  notes?: string;
  updatedAt?: unknown;
}

export interface SectorRecord {
  id: string;
  sector: string;
  kind: string;
  title: string;
  status: string;
  customerName?: string;
  assignee?: string;
  total: number;
  notes?: string;
  branchId?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  connection?: string;
  status: DeviceStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  actorUid: string;
  actorName?: string;
  summary: string;
  createdAt?: unknown;
}

export interface PaymentConfig {
  id: string;
  provider: Exclude<PaymentMethod, 'mixed'>;
  enabled: boolean;
  environment: 'sandbox' | 'production';
  status: 'ready' | 'pending_credentials' | 'disabled';
  merchantRef?: string;
  updatedAt?: unknown;
}

export type AppView =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'cash'
  | 'products'
  | 'stock'
  | 'purchases'
  | 'customers'
  | 'finance'
  | 'reports'
  | 'sector'
  | 'fiscal'
  | 'team'
  | 'branches'
  | 'devices'
  | 'integrations'
  | 'settings'
  | 'superadmin';
