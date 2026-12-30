import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_PLANS, makeId, ROLE_DEFAULT_PERMISSIONS, SECTORS } from './constants';
import type {
  AuditLog,
  Branch,
  CashMovement,
  CashRegister,
  CashSession,
  Category,
  Customer,
  Device,
  Expense,
  FiscalDocType,
  FiscalDocument,
  FiscalProfile,
  Member,
  Organization,
  PaymentConfig,
  PaymentMethod,
  PlanCode,
  Product,
  PurchaseOrder,
  PurchaseOrderItem,
  SaaSPlan,
  Sale,
  SaleItem,
  SectorRecord,
  StockMovement,
  StockMovementType,
  SubscriptionStatus,
  Supplier,
  UserProfile,
  UserRole,
} from '../types/pos';

function cleanStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

// ---- User Profile ----

export async function getOrCreateUserProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid,
      displayName: cleanStr(displayName || email.split('@')[0] || 'Utilizador', 120),
      email: cleanStr(email, 160),
      theme: 'light',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'activeOrgId' | 'activeBranchId' | 'theme'>>,
  current: UserProfile,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid,
      displayName: cleanStr(patch.displayName ?? current.displayName, 120),
      email: cleanStr(current.email, 160),
      theme: patch.theme ?? current.theme,
      updatedAt: serverTimestamp(),
    };
    if (patch.activeOrgId !== undefined || current.activeOrgId) {
      payload.activeOrgId = cleanStr(patch.activeOrgId ?? current.activeOrgId, 128);
    }
    if (patch.activeBranchId !== undefined || current.activeBranchId) {
      payload.activeBranchId = cleanStr(patch.activeBranchId ?? current.activeBranchId, 128);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---- Organizations & Onboarding ----

export async function listUserOrganizations(uid: string): Promise<Organization[]> {
  const path = 'organizations';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Organization, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listAllOrganizationsAdmin(): Promise<Organization[]> {
  const path = 'organizations';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Organization, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createOrganizationOnboarding(params: {
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  businessName: string;
  sectorId: string;
  currency: string;
  country: string;
  city?: string;
  phone?: string;
  nuit?: string;
  defaultTaxRate: number;
  branchName: string;
  registerName: string;
  firstProduct?: {
    name: string;
    barcode?: string;
    salePrice: number;
    costPrice: number;
    stock: number;
    unit: string;
  };
}): Promise<{ org: Organization; branch: Branch; register: CashRegister }> {
  const orgId = makeId('org');
  const branchId = makeId('br');
  const registerId = makeId('reg');
  const sectorCfg = SECTORS.find((s) => s.id === params.sectorId) ?? SECTORS[0];

  const batch = writeBatch(db);

  const orgData = {
    name: cleanStr(params.businessName, 120),
    ownerId: params.ownerUid,
    ownerEmail: cleanStr(params.ownerEmail, 160),
    sector: sectorCfg.id,
    currency: cleanStr(params.currency || 'MZN', 6),
    country: cleanStr(params.country || 'Moçambique', 60),
    city: cleanStr(params.city, 80),
    phone: cleanStr(params.phone, 40),
    nuit: cleanStr(params.nuit, 30),
    planCode: 'starter' as PlanCode,
    subscriptionStatus: 'trial' as SubscriptionStatus,
    enabledModules: [...sectorCfg.defaultModules],
    accentColor: '#0f172a',
    allowNegativeStock: false,
    maxCashierDiscountPct: 10,
    defaultTaxRate: Math.max(0, Math.min(100, Number(params.defaultTaxRate) || 0)),
    onboardingCompleted: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'organizations', orgId), orgData);

  batch.set(doc(db, 'organizations', orgId, 'members', params.ownerUid), {
    uid: params.ownerUid,
    displayName: cleanStr(params.ownerName || 'Proprietário', 120),
    email: cleanStr(params.ownerEmail, 160),
    role: 'owner' as UserRole,
    permissions: ['*'],
    branchId,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const branchData = {
    name: cleanStr(params.branchName || 'Filial Principal', 100),
    code: 'FIL-01',
    address: cleanStr(params.city, 200),
    phone: cleanStr(params.phone, 40),
    warehouseName: 'Armazém Principal',
    schedule: '08:00 - 18:00',
    active: true,
    createdAt: serverTimestamp(),
  };
  batch.set(doc(db, 'organizations', orgId, 'branches', branchId), branchData);

  const registerData = {
    name: cleanStr(params.registerName || 'Caixa 01', 80),
    code: 'CX-01',
    branchId,
    status: 'closed' as const,
    createdAt: serverTimestamp(),
  };
  batch.set(doc(db, 'organizations', orgId, 'cashRegisters', registerId), registerData);

  if (params.firstProduct && params.firstProduct.name.trim()) {
    const prodId = makeId('prod');
    const stockQty = Math.max(0, Number(params.firstProduct.stock) || 0);
    batch.set(doc(db, 'organizations', orgId, 'products', prodId), {
      name: cleanStr(params.firstProduct.name, 120),
      sku: 'PRD-001',
      barcode: cleanStr(params.firstProduct.barcode, 64),
      unit: cleanStr(params.firstProduct.unit || 'un', 20),
      costPrice: Math.max(0, Number(params.firstProduct.costPrice) || 0),
      salePrice: Math.max(0, Number(params.firstProduct.salePrice) || 0),
      stock: stockQty,
      minStock: 5,
      taxRate: orgData.defaultTaxRate,
      isService: false,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (stockQty > 0) {
      const movId = makeId('sm');
      batch.set(doc(db, 'organizations', orgId, 'stockMovements', movId), {
        productId: prodId,
        productName: cleanStr(params.firstProduct.name, 120),
        branchId,
        type: 'in' as StockMovementType,
        quantityDelta: stockQty,
        previousStock: 0,
        newStock: stockQty,
        unitCost: Math.max(0, Number(params.firstProduct.costPrice) || 0),
        reason: 'Stock inicial no onboarding',
        createdByUid: params.ownerUid,
        createdByName: cleanStr(params.ownerName, 120),
        createdAt: serverTimestamp(),
      });
    }
  }

  batch.set(doc(db, 'organizations', orgId, 'fiscalProfile', 'current'), {
    legalName: cleanStr(params.businessName, 120),
    nuit: cleanStr(params.nuit, 30),
    taxRegime: 'geral',
    ivaRate: orgData.defaultTaxRate,
    seriesPrefix: 'FT2026',
    certificationState: 'pending_validation',
    notes: 'Configuração fiscal inicial desacoplada das vendas comerciais. Pendente de validação formal AT.',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', orgId, 'auditLogs', makeId('aud')), {
    action: 'org_created',
    entityType: 'organization',
    entityId: orgId,
    actorUid: params.ownerUid,
    actorName: cleanStr(params.ownerName, 120),
    summary: `Estabelecimento "${cleanStr(params.businessName, 80)}" criado no setor ${sectorCfg.label}.`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      org: { id: orgId, ...orgData },
      branch: { id: branchId, ...branchData },
      register: { id: registerId, ...registerData },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}`);
  }
}

export async function updateOrganizationSettings(
  orgId: string,
  org: Organization,
  patch: Partial<Pick<Organization, 'name' | 'sector' | 'currency' | 'country' | 'city' | 'phone' | 'nuit' | 'enabledModules' | 'accentColor' | 'allowNegativeStock' | 'maxCashierDiscountPct' | 'defaultTaxRate' | 'onboardingCompleted'>>,
): Promise<void> {
  const path = `organizations/${orgId}`;
  try {
    const payload = {
      name: cleanStr(patch.name ?? org.name, 120),
      ownerId: org.ownerId,
      ownerEmail: cleanStr(org.ownerEmail, 160),
      sector: cleanStr(patch.sector ?? org.sector, 40),
      currency: cleanStr(patch.currency ?? org.currency, 6),
      country: cleanStr(patch.country ?? org.country, 60),
      city: cleanStr(patch.city ?? org.city, 80),
      phone: cleanStr(patch.phone ?? org.phone, 40),
      nuit: cleanStr(patch.nuit ?? org.nuit, 30),
      planCode: org.planCode,
      subscriptionStatus: org.subscriptionStatus,
      enabledModules: patch.enabledModules ?? org.enabledModules,
      accentColor: cleanStr(patch.accentColor ?? org.accentColor ?? '#0f172a', 20),
      allowNegativeStock: Boolean(patch.allowNegativeStock ?? org.allowNegativeStock ?? false),
      maxCashierDiscountPct: Math.max(0, Math.min(100, Number(patch.maxCashierDiscountPct ?? org.maxCashierDiscountPct ?? 10))),
      defaultTaxRate: Math.max(0, Math.min(100, Number(patch.defaultTaxRate ?? org.defaultTaxRate ?? 0))),
      onboardingCompleted: Boolean(patch.onboardingCompleted ?? org.onboardingCompleted ?? true),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'organizations', orgId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminUpdateOrganizationStatus(
  org: Organization,
  planCode: PlanCode,
  subscriptionStatus: SubscriptionStatus,
): Promise<void> {
  const path = `organizations/${org.id}`;
  try {
    await updateDoc(doc(db, 'organizations', org.id), {
      planCode,
      subscriptionStatus,
      enabledModules: org.enabledModules,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---- Generic org subcollection list helper ----

export async function fetchOrgCollection<T>(
  orgId: string,
  sub: string,
  maxItems = 150,
  orderField?: string,
): Promise<T[]> {
  const path = `organizations/${orgId}/${sub}`;
  try {
    const ref = collection(db, 'organizations', orgId, sub);
    const q = orderField
      ? query(ref, orderBy(orderField, 'desc'), limit(maxItems))
      : query(ref, limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---- Categories & Products ----

export async function createCategory(orgId: string, name: string, description = ''): Promise<Category> {
  const id = makeId('cat');
  const data = {
    name: cleanStr(name, 60),
    description: cleanStr(description, 160),
    sortOrder: 0,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'categories', id), data);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${orgId}/categories/${id}`);
  }
}

export async function deleteCategory(orgId: string, categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `organizations/${orgId}/categories/${categoryId}`);
  }
}

export async function saveProduct(
  orgId: string,
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  actor: { uid: string; name: string },
  existingProduct?: Product,
): Promise<Product> {
  const id = existingProduct?.id ?? makeId('prd');
  const sanitized = {
    name: cleanStr(input.name, 120),
    sku: cleanStr(input.sku, 40),
    barcode: cleanStr(input.barcode, 64),
    categoryId: cleanStr(input.categoryId, 128),
    categoryName: cleanStr(input.categoryName, 60),
    unit: cleanStr(input.unit || 'un', 20),
    costPrice: Math.max(0, Number(input.costPrice) || 0),
    salePrice: Math.max(0, Number(input.salePrice) || 0),
    stock: Number(input.stock) || 0,
    minStock: Math.max(0, Number(input.minStock) || 0),
    taxRate: Math.max(0, Math.min(100, Number(input.taxRate) || 0)),
    description: cleanStr(input.description, 400),
    supplierId: cleanStr(input.supplierId, 128),
    variants: cleanStr(input.variants, 200),
    expiryDate: cleanStr(input.expiryDate, 20),
    serialNumber: cleanStr(input.serialNumber, 60),
    isService: Boolean(input.isService),
    imageUrl: cleanStr(input.imageUrl, 500),
    recipeItems: (input.recipeItems || []).slice(0, 30),
    active: input.active !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (existingProduct) {
      batch.update(doc(db, 'organizations', orgId, 'products', id), sanitized);
      if (existingProduct.stock !== sanitized.stock && !sanitized.isService) {
        const delta = Number((sanitized.stock - existingProduct.stock).toFixed(3));
        batch.set(doc(db, 'organizations', orgId, 'stockMovements', makeId('sm')), {
          productId: id,
          productName: sanitized.name,
          type: 'adjustment' as StockMovementType,
          quantityDelta: delta,
          previousStock: existingProduct.stock,
          newStock: sanitized.stock,
          unitCost: sanitized.costPrice,
          reason: 'Ajustamento na edição do produto',
          createdByUid: actor.uid,
          createdByName: cleanStr(actor.name, 120),
          createdAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(doc(db, 'organizations', orgId, 'products', id), {
        ...sanitized,
        createdAt: serverTimestamp(),
      });
      if (sanitized.stock !== 0 && !sanitized.isService) {
        batch.set(doc(db, 'organizations', orgId, 'stockMovements', makeId('sm')), {
          productId: id,
          productName: sanitized.name,
          type: 'in' as StockMovementType,
          quantityDelta: sanitized.stock,
          previousStock: 0,
          newStock: sanitized.stock,
          unitCost: sanitized.costPrice,
          reason: 'Cadastro inicial do produto',
          createdByUid: actor.uid,
          createdByName: cleanStr(actor.name, 120),
          createdAt: serverTimestamp(),
        });
      }
    }
    batch.set(doc(db, 'organizations', orgId, 'auditLogs', makeId('aud')), {
      action: existingProduct ? 'product_updated' : 'product_created',
      entityType: 'product',
      entityId: id,
      actorUid: actor.uid,
      actorName: cleanStr(actor.name, 120),
      summary: `${existingProduct ? 'Atualizou' : 'Criou'} produto "${sanitized.name}".`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { id, ...sanitized };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/products/${id}`);
  }
}

export async function recordStockAdjustment(params: {
  orgId: string;
  product: Product;
  type: StockMovementType;
  quantityDelta: number;
  reason: string;
  branchId?: string;
  actor: { uid: string; name: string };
}): Promise<number> {
  const newStock = Number((params.product.stock + params.quantityDelta).toFixed(3));
  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', params.orgId, 'products', params.product.id), {
    stock: newStock,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organizations', params.orgId, 'stockMovements', makeId('sm')), {
    productId: params.product.id,
    productName: cleanStr(params.product.name, 120),
    branchId: cleanStr(params.branchId, 128),
    type: params.type,
    quantityDelta: params.quantityDelta,
    previousStock: params.product.stock,
    newStock,
    unitCost: params.product.costPrice,
    reason: cleanStr(params.reason || 'Movimento manual de stock', 240),
    createdByUid: params.actor.uid,
    createdByName: cleanStr(params.actor.name, 120),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return newStock;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${params.orgId}/stockMovements`);
  }
}

// ---- Cash Register & Sessions ----

export async function createCashRegister(
  orgId: string,
  name: string,
  code: string,
  branchId?: string,
): Promise<CashRegister> {
  const id = makeId('reg');
  const data = {
    name: cleanStr(name, 80),
    code: cleanStr(code, 24),
    branchId: cleanStr(branchId, 128),
    status: 'closed' as const,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'cashRegisters', id), data);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${orgId}/cashRegisters/${id}`);
  }
}

export async function openCashSession(params: {
  orgId: string;
  register: CashRegister;
  openingFloat: number;
  branchId?: string;
  actor: { uid: string; name: string };
}): Promise<CashSession> {
  const sessionId = makeId('ses');
  const opening = Math.max(0, Number(params.openingFloat) || 0);
  const data = {
    registerId: params.register.id,
    registerName: cleanStr(params.register.name, 80),
    branchId: cleanStr(params.branchId || params.register.branchId, 128),
    openedByUid: params.actor.uid,
    openedByName: cleanStr(params.actor.name, 120),
    openingFloat: opening,
    cashSales: 0,
    cashIn: 0,
    cashOut: 0,
    expectedCash: opening,
    status: 'open' as const,
    openedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'organizations', params.orgId, 'cashSessions', sessionId), data);
  batch.update(doc(db, 'organizations', params.orgId, 'cashRegisters', params.register.id), {
    status: 'open',
    activeSessionId: sessionId,
  });
  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', makeId('aud')), {
    action: 'cash_opened',
    entityType: 'cashSession',
    entityId: sessionId,
    actorUid: params.actor.uid,
    actorName: cleanStr(params.actor.name, 120),
    summary: `Abriu caixa "${params.register.name}" com fundo de ${opening.toFixed(2)}.`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return { id: sessionId, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${params.orgId}/cashSessions/${sessionId}`);
  }
}

export async function addCashMovement(params: {
  orgId: string;
  session: CashSession;
  type: 'in' | 'out' | 'expense' | 'withdrawal';
  amount: number;
  reason: string;
  actor: { uid: string; name: string };
}): Promise<void> {
  const amt = Math.max(0.01, Number(params.amount) || 0.01);
  const isIn = params.type === 'in';
  const cashIn = (params.session.cashIn || 0) + (isIn ? amt : 0);
  const cashOut = (params.session.cashOut || 0) + (isIn ? 0 : amt);
  const expectedCash = Number(((params.session.openingFloat || 0) + (params.session.cashSales || 0) + cashIn - cashOut).toFixed(2));

  const batch = writeBatch(db);
  batch.set(doc(db, 'organizations', params.orgId, 'cashMovements', makeId('cm')), {
    sessionId: params.session.id,
    type: params.type,
    amount: amt,
    reason: cleanStr(params.reason, 200),
    createdByUid: params.actor.uid,
    createdByName: cleanStr(params.actor.name, 120),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'organizations', params.orgId, 'cashSessions', params.session.id), {
    cashSales: params.session.cashSales || 0,
    cashIn,
    cashOut,
    expectedCash,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${params.orgId}/cashMovements`);
  }
}

export async function closeCashSession(params: {
  orgId: string;
  session: CashSession;
  countedCash: number;
  differenceReason?: string;
  actor: { uid: string; name: string };
}): Promise<void> {
  const counted = Math.max(0, Number(params.countedCash) || 0);
  const diff = Number((counted - params.session.expectedCash).toFixed(2));
  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', params.orgId, 'cashSessions', params.session.id), {
    countedCash: counted,
    difference: diff,
    differenceReason: cleanStr(params.differenceReason, 300),
    status: 'closed',
    closedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'organizations', params.orgId, 'cashRegisters', params.session.registerId), {
    status: 'closed',
    activeSessionId: '',
  });
  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', makeId('aud')), {
    action: 'cash_closed',
    entityType: 'cashSession',
    entityId: params.session.id,
    actorUid: params.actor.uid,
    actorName: cleanStr(params.actor.name, 120),
    summary: `Fechou caixa "${params.session.registerName}" (diferença: ${diff.toFixed(2)}).`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${params.orgId}/cashSessions/${params.session.id}`);
  }
}

// ---- Sales Checkout (Idempotent) ----

export async function createSaleCheckout(params: {
  orgId: string;
  branchId?: string;
  activeSession?: CashSession | null;
  customer?: Customer | null;
  items: SaleItem[];
  discountTotal: number;
  paymentMethod: PaymentMethod;
  paidTotal: number;
  status?: Sale['status'];
  notes?: string;
  productsSnapshot: Product[];
  clientOperationId?: string;
  syncedFromOffline?: boolean;
  cashDrawerAmount?: number;
  actor: { uid: string; name: string };
}): Promise<Sale> {
  const clientOperationId = cleanStr(params.clientOperationId || makeId('op'), 100);

  // Idempotency check against existing sales
  const existingQ = query(
    collection(db, 'organizations', params.orgId, 'sales'),
    where('clientOperationId', '==', clientOperationId),
    limit(1),
  );
  const existingSnap = await getDocs(existingQ);
  if (!existingSnap.empty) {
    const d = existingSnap.docs[0];
    return { id: d.id, ...(d.data() as Omit<Sale, 'id'>) };
  }

  const saleId = makeId('sale');
  const receiptNumber = `VD-${Date.now().toString().slice(-6)}`;
  const subtotal = Number(params.items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0).toFixed(2));
  const discountTotal = Math.max(0, Number(params.discountTotal) || 0);
  const taxTotal = Number(
    params.items.reduce((acc, i) => {
      const base = Math.max(0, i.unitPrice * i.quantity - i.discount);
      return acc + (base * (i.taxRate || 0)) / (100 + (i.taxRate || 0));
    }, 0).toFixed(2),
  );
  const total = Math.max(0, Number((subtotal - discountTotal).toFixed(2)));
  const isSuspended = params.status === 'suspended';
  const paidTotal = isSuspended ? 0 : Math.max(0, Math.min(total, Number(params.paidTotal) || 0));
  const balanceDue = Math.max(0, Number((total - paidTotal).toFixed(2)));

  let paymentStatus: Sale['paymentStatus'] = 'paid';
  let status: Sale['status'] = params.status || 'completed';
  if (isSuspended) {
    paymentStatus = 'pending_confirmation';
  } else if (params.paymentMethod === 'credit') {
    paymentStatus = 'credit';
    status = 'credit';
  } else if (balanceDue > 0) {
    paymentStatus = 'partial';
    status = 'partial';
  } else if (['mpesa', 'emola', 'mkesh', 'transfer'].includes(params.paymentMethod) && paidTotal === 0) {
    paymentStatus = 'pending_confirmation';
  }

  const saleData = {
    receiptNumber,
    clientOperationId,
    branchId: cleanStr(params.branchId, 128),
    sessionId: cleanStr(params.activeSession?.id, 128),
    customerId: cleanStr(params.customer?.id, 128),
    customerName: cleanStr(params.customer?.name || 'Consumidor Final', 120),
    cashierUid: params.actor.uid,
    cashierName: cleanStr(params.actor.name, 120),
    items: params.items.slice(0, 100),
    subtotal,
    discountTotal,
    taxTotal,
    total,
    paidTotal,
    balanceDue,
    paymentMethod: params.paymentMethod,
    paymentStatus,
    status,
    notes: cleanStr(params.notes, 300),
    syncedFromOffline: Boolean(params.syncedFromOffline),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'organizations', params.orgId, 'sales', saleId), saleData);

  if (!isSuspended) {
    const productMap = new Map(params.productsSnapshot.map((p) => [p.id, p]));
    for (const item of params.items) {
      const prod = productMap.get(item.productId);
      if (prod && !prod.isService) {
        const nextStock = Number((prod.stock - item.quantity).toFixed(3));
        batch.update(doc(db, 'organizations', params.orgId, 'products', prod.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'organizations', params.orgId, 'stockMovements', makeId('sm')), {
          productId: prod.id,
          productName: cleanStr(prod.name, 120),
          branchId: cleanStr(params.branchId, 128),
          type: 'sale' as StockMovementType,
          quantityDelta: -item.quantity,
          previousStock: prod.stock,
          newStock: nextStock,
          unitCost: prod.costPrice,
          referenceId: saleId,
          reason: `Venda ${receiptNumber}`,
          createdByUid: params.actor.uid,
          createdByName: cleanStr(params.actor.name, 120),
          createdAt: serverTimestamp(),
        });
        // Recipe / composition ingredient deduction
        if (prod.recipeItems && prod.recipeItems.length > 0) {
          for (const ing of prod.recipeItems) {
            const ingProd = productMap.get(ing.productId);
            if (ingProd && !ingProd.isService) {
              const deduct = Number((ing.quantity * item.quantity).toFixed(3));
              const nextIng = Number((ingProd.stock - deduct).toFixed(3));
              batch.update(doc(db, 'organizations', params.orgId, 'products', ingProd.id), {
                stock: nextIng,
                updatedAt: serverTimestamp(),
              });
              batch.set(doc(db, 'organizations', params.orgId, 'stockMovements', makeId('sm')), {
                productId: ingProd.id,
                productName: cleanStr(ingProd.name, 120),
                branchId: cleanStr(params.branchId, 128),
                type: 'production' as StockMovementType,
                quantityDelta: -deduct,
                previousStock: ingProd.stock,
                newStock: nextIng,
                unitCost: ingProd.costPrice,
                referenceId: saleId,
                reason: `Ficha técnica: ${prod.name} (${receiptNumber})`,
                createdByUid: params.actor.uid,
                createdByName: cleanStr(params.actor.name, 120),
                createdAt: serverTimestamp(),
              });
            }
          }
        }
      }
    }

    // Update cash session expectedCash ONLY with physical cash (never M-Pesa/e-Mola/mKesh/bank!)
    const drawerDelta =
      params.cashDrawerAmount !== undefined
        ? Math.max(0, Math.min(total, Number(params.cashDrawerAmount) || 0))
        : params.paymentMethod === 'cash'
          ? paidTotal
          : 0;
    if (params.activeSession && params.activeSession.status === 'open' && drawerDelta > 0) {
      const cashSales = Number(((params.activeSession.cashSales || 0) + drawerDelta).toFixed(2));
      const expectedCash = Number(((params.activeSession.openingFloat || 0) + cashSales + (params.activeSession.cashIn || 0) - (params.activeSession.cashOut || 0)).toFixed(2));
      batch.update(doc(db, 'organizations', params.orgId, 'cashSessions', params.activeSession.id), {
        cashSales,
        cashIn: params.activeSession.cashIn || 0,
        cashOut: params.activeSession.cashOut || 0,
        expectedCash,
        updatedAt: serverTimestamp(),
      });
    }

    // Update customer loyalty & credit balance
    if (params.customer) {
      const earnedPoints = Math.floor(paidTotal / 100);
      const nextPoints = (params.customer.points || 0) + earnedPoints;
      const nextSpent = Number(((params.customer.totalSpent || 0) + total).toFixed(2));
      const nextCredit = Number(((params.customer.creditBalance || 0) + (params.paymentMethod === 'credit' ? balanceDue : 0)).toFixed(2));
      const nextTier: Customer['tier'] =
        nextSpent >= 100000 ? 'vip' : nextSpent >= 40000 ? 'gold' : nextSpent >= 15000 ? 'silver' : 'bronze';
      batch.update(doc(db, 'organizations', params.orgId, 'customers', params.customer.id), {
        points: nextPoints,
        totalSpent: nextSpent,
        creditBalance: nextCredit,
        tier: nextTier,
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', makeId('aud')), {
    action: isSuspended ? 'sale_suspended' : 'sale_created',
    entityType: 'sale',
    entityId: saleId,
    actorUid: params.actor.uid,
    actorName: cleanStr(params.actor.name, 120),
    summary: `${isSuspended ? 'Suspendeu' : 'Registou'} venda ${receiptNumber} (${total.toFixed(2)}).`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { id: saleId, ...saleData };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${params.orgId}/sales/${saleId}`);
  }
}

export async function updateSaleStatus(
  orgId: string,
  sale: Sale,
  patch: { status: Sale['status']; paymentStatus: Sale['paymentStatus']; paidTotal: number; balanceDue: number; notes?: string },
  actor: { uid: string; name: string },
  productsSnapshot?: Product[],
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', orgId, 'sales', sale.id), {
    paidTotal: Math.max(0, Number(patch.paidTotal) || 0),
    balanceDue: Math.max(0, Number(patch.balanceDue) || 0),
    paymentStatus: patch.paymentStatus,
    status: patch.status,
    notes: cleanStr(patch.notes ?? sale.notes, 300),
    updatedAt: serverTimestamp(),
  });

  if (patch.status === 'refunded' && sale.status !== 'refunded' && sale.status !== 'suspended' && productsSnapshot) {
    const productMap = new Map(productsSnapshot.map((p) => [p.id, p]));
    for (const item of sale.items) {
      const prod = productMap.get(item.productId);
      if (prod && !prod.isService) {
        const nextStock = Number((prod.stock + item.quantity).toFixed(3));
        batch.update(doc(db, 'organizations', orgId, 'products', prod.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'organizations', orgId, 'stockMovements', makeId('sm')), {
          productId: prod.id,
          productName: cleanStr(prod.name, 120),
          type: 'return' as StockMovementType,
          quantityDelta: item.quantity,
          previousStock: prod.stock,
          newStock: nextStock,
          unitCost: prod.costPrice,
          referenceId: sale.id,
          reason: `Devolução da venda ${sale.receiptNumber}`,
          createdByUid: actor.uid,
          createdByName: cleanStr(actor.name, 120),
          createdAt: serverTimestamp(),
        });
      }
    }
  }

  batch.set(doc(db, 'organizations', orgId, 'auditLogs', makeId('aud')), {
    action: patch.status === 'refunded' ? 'sale_refunded' : 'sale_updated',
    entityType: 'sale',
    entityId: sale.id,
    actorUid: actor.uid,
    actorName: cleanStr(actor.name, 120),
    summary: `Atualizou venda ${sale.receiptNumber} para "${patch.status}".`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/sales/${sale.id}`);
  }
}

// ---- Suppliers & Purchase Orders ----

export async function saveSupplier(
  orgId: string,
  input: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>,
  existing?: Supplier,
): Promise<Supplier> {
  const id = existing?.id ?? makeId('sup');
  const data = {
    name: cleanStr(input.name, 120),
    nuit: cleanStr(input.nuit, 30),
    phone: cleanStr(input.phone, 40),
    email: cleanStr(input.email, 160),
    address: cleanStr(input.address, 200),
    balance: Number(input.balance) || 0,
    notes: cleanStr(input.notes, 300),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(doc(db, 'organizations', orgId, 'suppliers', id), data);
    } else {
      await setDoc(doc(db, 'organizations', orgId, 'suppliers', id), { ...data, createdAt: serverTimestamp() });
    }
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/suppliers/${id}`);
  }
}

export async function createPurchaseOrder(params: {
  orgId: string;
  supplier: Supplier;
  branchId?: string;
  items: PurchaseOrderItem[];
  notes?: string;
  actor: { uid: string; name: string };
}): Promise<PurchaseOrder> {
  const id = makeId('po');
  const total = Number(params.items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const data = {
    number: `EC-${Date.now().toString().slice(-6)}`,
    supplierId: params.supplier.id,
    supplierName: cleanStr(params.supplier.name, 120),
    branchId: cleanStr(params.branchId, 128),
    status: 'ordered' as const,
    items: params.items.slice(0, 100),
    total,
    paidAmount: 0,
    notes: cleanStr(params.notes, 300),
    createdByUid: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', params.orgId, 'purchaseOrders', id), data);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${params.orgId}/purchaseOrders/${id}`);
  }
}

export async function receivePurchaseOrder(params: {
  orgId: string;
  po: PurchaseOrder;
  productsSnapshot: Product[];
  actor: { uid: string; name: string };
}): Promise<void> {
  if (params.po.status === 'received' || params.po.status === 'cancelled') return;
  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', params.orgId, 'purchaseOrders', params.po.id), {
    status: 'received',
    paidAmount: params.po.paidAmount,
    notes: cleanStr(params.po.notes, 300),
    updatedAt: serverTimestamp(),
  });
  const map = new Map(params.productsSnapshot.map((p) => [p.id, p]));
  for (const item of params.po.items) {
    const prod = map.get(item.productId);
    if (prod && !prod.isService) {
      const nextStock = Number((prod.stock + item.quantity).toFixed(3));
      batch.update(doc(db, 'organizations', params.orgId, 'products', prod.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'organizations', params.orgId, 'stockMovements', makeId('sm')), {
        productId: prod.id,
        productName: cleanStr(prod.name, 120),
        branchId: cleanStr(params.po.branchId, 128),
        type: 'purchase' as StockMovementType,
        quantityDelta: item.quantity,
        previousStock: prod.stock,
        newStock: nextStock,
        unitCost: item.unitCost,
        referenceId: params.po.id,
        reason: `Receção da encomenda ${params.po.number}`,
        createdByUid: params.actor.uid,
        createdByName: cleanStr(params.actor.name, 120),
        createdAt: serverTimestamp(),
      });
    }
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${params.orgId}/purchaseOrders/${params.po.id}`);
  }
}

// ---- Customers ----

export async function saveCustomer(
  orgId: string,
  input: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>,
  existing?: Customer,
): Promise<Customer> {
  const id = existing?.id ?? makeId('cus');
  const data = {
    name: cleanStr(input.name, 120),
    phone: cleanStr(input.phone, 40),
    email: cleanStr(input.email, 160),
    nuit: cleanStr(input.nuit, 30),
    address: cleanStr(input.address, 200),
    points: Math.max(0, Number(input.points) || 0),
    tier: input.tier || 'bronze',
    creditBalance: Math.max(0, Number(input.creditBalance) || 0),
    totalSpent: Math.max(0, Number(input.totalSpent) || 0),
    consentMarketing: Boolean(input.consentMarketing),
    notes: cleanStr(input.notes, 300),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(doc(db, 'organizations', orgId, 'customers', id), data);
    } else {
      await setDoc(doc(db, 'organizations', orgId, 'customers', id), { ...data, createdAt: serverTimestamp() });
    }
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/customers/${id}`);
  }
}

// ---- Expenses ----

export async function saveExpense(
  orgId: string,
  input: Omit<Expense, 'id' | 'createdAt' | 'updatedAt' | 'createdByUid'>,
  actorUid: string,
  existing?: Expense,
): Promise<Expense> {
  const id = existing?.id ?? makeId('exp');
  const data = {
    category: cleanStr(input.category, 60),
    description: cleanStr(input.description, 200),
    amount: Math.max(0.01, Number(input.amount) || 0.01),
    status: input.status,
    dueDate: cleanStr(input.dueDate, 20),
    paymentMethod: cleanStr(input.paymentMethod, 40),
    branchId: cleanStr(input.branchId, 128),
    createdByUid: existing?.createdByUid ?? actorUid,
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(doc(db, 'organizations', orgId, 'expenses', id), {
        category: data.category,
        description: data.description,
        amount: data.amount,
        status: data.status,
        dueDate: data.dueDate,
        paymentMethod: data.paymentMethod,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'organizations', orgId, 'expenses', id), { ...data, createdAt: serverTimestamp() });
    }
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/expenses/${id}`);
  }
}

// ---- Members & Branches ----

export async function saveMember(
  orgId: string,
  input: { displayName: string; email?: string; role: UserRole; branchId?: string; permissions?: string[]; active?: boolean },
  existing?: Member,
): Promise<Member> {
  const id = existing?.id ?? makeId('mem');
  const mutableData = {
    displayName: cleanStr(input.displayName, 120),
    email: cleanStr(input.email, 160),
    role: input.role,
    permissions: (input.permissions && input.permissions.length > 0) ? input.permissions.slice(0, 40) : ROLE_DEFAULT_PERMISSIONS[input.role],
    branchId: cleanStr(input.branchId, 128),
    active: input.active !== false,
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(doc(db, 'organizations', orgId, 'members', id), mutableData);
      return { id, uid: cleanStr(existing.uid, 128), ...mutableData };
    }
    const createData = {
      uid: '',
      ...mutableData,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'organizations', orgId, 'members', id), createData);
    return { id, ...createData };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/members/${id}`);
  }
}

export async function removeMember(orgId: string, memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `organizations/${orgId}/members/${memberId}`);
  }
}

export async function createBranch(
  orgId: string,
  input: Omit<Branch, 'id' | 'createdAt'>,
): Promise<Branch> {
  const id = makeId('br');
  const data = {
    name: cleanStr(input.name, 100),
    code: cleanStr(input.code, 24),
    address: cleanStr(input.address, 200),
    phone: cleanStr(input.phone, 40),
    warehouseName: cleanStr(input.warehouseName, 100),
    schedule: cleanStr(input.schedule, 120),
    active: true,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'branches', id), data);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${orgId}/branches/${id}`);
  }
}

// ---- Fiscal Module (Decoupled, Pending Validation) ----

export async function getFiscalProfile(orgId: string): Promise<FiscalProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId, 'fiscalProfile', 'current'));
    return snap.exists() ? (snap.data() as FiscalProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `organizations/${orgId}/fiscalProfile/current`);
  }
}

export async function saveFiscalProfile(orgId: string, profile: Omit<FiscalProfile, 'updatedAt' | 'certificationState'>): Promise<void> {
  try {
    await setDoc(doc(db, 'organizations', orgId, 'fiscalProfile', 'current'), {
      legalName: cleanStr(profile.legalName, 120),
      nuit: cleanStr(profile.nuit, 30),
      taxRegime: profile.taxRegime,
      ivaRate: Math.max(0, Math.min(100, Number(profile.ivaRate) || 0)),
      seriesPrefix: cleanStr(profile.seriesPrefix || 'FT2026', 16),
      certificationState: 'pending_validation',
      notes: cleanStr(profile.notes, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/fiscalProfile/current`);
  }
}

export async function issueFiscalDocument(params: {
  orgId: string;
  docType: FiscalDocType;
  series: string;
  customerName?: string;
  customerNuit?: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  saleId?: string;
  reason?: string;
  actorUid: string;
  seqNumber: number;
}): Promise<FiscalDocument> {
  const id = makeId('fdoc');
  const number = `${cleanStr(params.series, 16)}/${String(params.seqNumber).padStart(5, '0')}`;
  const data = {
    docType: params.docType,
    series: cleanStr(params.series, 20),
    number,
    saleId: cleanStr(params.saleId, 128),
    customerName: cleanStr(params.customerName || 'Consumidor Final', 120),
    customerNuit: cleanStr(params.customerNuit, 30),
    subtotal: Math.max(0, Number(params.subtotal) || 0),
    taxAmount: Math.max(0, Number(params.taxAmount) || 0),
    total: Math.max(0, Number(params.total) || 0),
    certificationStatus: 'pending_validation' as const,
    reason: cleanStr(params.reason, 240),
    issuedByUid: params.actorUid,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', params.orgId, 'fiscalDocuments', id), data);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `organizations/${params.orgId}/fiscalDocuments/${id}`);
  }
}

// ---- Payment Adapter Configs ----

export async function savePaymentConfig(
  orgId: string,
  config: Omit<PaymentConfig, 'id' | 'updatedAt'>,
): Promise<PaymentConfig> {
  const id = config.provider;
  const data = {
    provider: config.provider,
    enabled: Boolean(config.enabled),
    environment: config.environment,
    status: config.status,
    merchantRef: cleanStr(config.merchantRef, 80),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'paymentConfigs', id), data);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/paymentConfigs/${id}`);
  }
}

// ---- Sector Records ----

export async function saveSectorRecord(
  orgId: string,
  input: Omit<SectorRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdByUid'>,
  actorUid: string,
  existing?: SectorRecord,
): Promise<SectorRecord> {
  const id = existing?.id ?? makeId('sec');
  const data = {
    sector: cleanStr(input.sector, 40),
    kind: cleanStr(input.kind, 40),
    title: cleanStr(input.title, 120),
    status: cleanStr(input.status, 40),
    customerName: cleanStr(input.customerName, 120),
    assignee: cleanStr(input.assignee, 100),
    total: Math.max(0, Number(input.total) || 0),
    notes: cleanStr(input.notes, 400),
    branchId: cleanStr(input.branchId, 128),
    createdByUid: existing?.createdByUid ?? actorUid,
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(doc(db, 'organizations', orgId, 'sectorRecords', id), data);
    } else {
      await setDoc(doc(db, 'organizations', orgId, 'sectorRecords', id), { ...data, createdAt: serverTimestamp() });
    }
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/sectorRecords/${id}`);
  }
}

export async function deleteSectorRecord(orgId: string, recordId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'sectorRecords', recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `organizations/${orgId}/sectorRecords/${recordId}`);
  }
}

// ---- Devices ----

export async function saveDevice(
  orgId: string,
  input: Omit<Device, 'id' | 'createdAt' | 'updatedAt'>,
  existing?: Device,
): Promise<Device> {
  const id = existing?.id ?? makeId('dev');
  const data = {
    name: cleanStr(input.name, 80),
    type: input.type,
    connection: cleanStr(input.connection, 60),
    status: input.status,
    notes: cleanStr(input.notes, 200),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(doc(db, 'organizations', orgId, 'devices', id), data);
    } else {
      await setDoc(doc(db, 'organizations', orgId, 'devices', id), { ...data, createdAt: serverTimestamp() });
    }
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `organizations/${orgId}/devices/${id}`);
  }
}

// ---- Super Admin Plans ----

export async function listSaaSPlans(): Promise<SaaSPlan[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'plans'), where('active', 'in', [true, false]), limit(20)),
    );
    if (snap.empty) {
      return DEFAULT_PLANS.map((p) => ({ ...p }));
    }
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaaSPlan, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'plans');
  }
}

export async function upsertSaaSPlan(plan: Omit<SaaSPlan, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'plans', plan.id), {
      code: plan.code,
      name: cleanStr(plan.name, 60),
      monthlyPriceMzn: Math.max(0, Number(plan.monthlyPriceMzn) || 0),
      maxBranches: Math.max(1, Number(plan.maxBranches) || 1),
      maxTerminals: Math.max(1, Number(plan.maxTerminals) || 1),
      maxUsers: Math.max(1, Number(plan.maxUsers) || 1),
      features: (plan.features || []).slice(0, 20),
      active: Boolean(plan.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `plans/${plan.id}`);
  }
}

export async function fetchAuditLogs(orgId: string): Promise<AuditLog[]> {
  return fetchOrgCollection<AuditLog>(orgId, 'auditLogs', 80, 'createdAt');
}

export async function fetchStockMovements(orgId: string): Promise<StockMovement[]> {
  return fetchOrgCollection<StockMovement>(orgId, 'stockMovements', 120, 'createdAt');
}

export async function fetchCashMovements(orgId: string): Promise<CashMovement[]> {
  return fetchOrgCollection<CashMovement>(orgId, 'cashMovements', 100, 'createdAt');
}

export async function fetchFiscalDocuments(orgId: string): Promise<FiscalDocument[]> {
  return fetchOrgCollection<FiscalDocument>(orgId, 'fiscalDocuments', 100, 'createdAt');
}
