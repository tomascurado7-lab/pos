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
  FiscalDocument,
  FiscalProfile,
  Member,
  Organization,
  PaymentConfig,
  Product,
  PurchaseOrder,
  Sale,
  SectorRecord,
  StockMovement,
  Supplier,
} from '../types/pos';
import type { OfflineSaleEntry } from '../lib/offlineDb';

export type BreakUiMode = 'real' | 'demo' | 'worst' | 'empty' | 'one' | 'huge';

export const BREAK_UI_MODES: { id: BreakUiMode; label: string }[] = [
  { id: 'real', label: 'Real' },
  { id: 'demo', label: 'Demo' },
  { id: 'worst', label: 'Worst case' },
  { id: 'empty', label: 'Empty' },
  { id: 'one', label: 'One' },
  { id: 'huge', label: '1,000 rows' },
];

export interface BreakUiDataset {
  orgPatch: Partial<Organization>;
  branches: Branch[];
  members: Member[];
  categories: Category[];
  products: Product[];
  registers: CashRegister[];
  sessions: CashSession[];
  cashMovements: CashMovement[];
  sales: Sale[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  customers: Customer[];
  expenses: Expense[];
  fiscalProfile: FiscalProfile | null;
  fiscalDocs: FiscalDocument[];
  sectorRecords: SectorRecord[];
  devices: Device[];
  paymentConfigs: PaymentConfig[];
  auditLogs: AuditLog[];
  offlineSales: OfflineSaleEntry[];
}

function isoDaysAgo(days: number, hour = 10): string {
  const d = new Date();
  d.setHours(hour, 15, 0, 0);
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

export function isBreakUiMode(value: string | null): value is BreakUiMode {
  return BREAK_UI_MODES.some((m) => m.id === value);
}

function buildDemoDataset(): BreakUiDataset {
  const categories: Category[] = [
    { id: 'cat-1', name: 'Bebidas', sortOrder: 1 },
    { id: 'cat-2', name: 'Mercearia', sortOrder: 2 },
    { id: 'cat-3', name: 'Higiene', sortOrder: 3 },
    { id: 'cat-4', name: 'Padaria', sortOrder: 4 },
  ];

  const products: Product[] = [
    {
      id: 'prd-1',
      name: 'Arroz Nacional 5kg',
      sku: 'ARR-005',
      barcode: '5601001000012',
      categoryId: 'cat-2',
      categoryName: 'Mercearia',
      unit: 'sc',
      costPrice: 310,
      salePrice: 420,
      stock: 48,
      minStock: 10,
      taxRate: 16,
      active: true,
    },
    {
      id: 'prd-2',
      name: 'Óleo Alimentar 1L',
      sku: 'OLE-001',
      barcode: '5601001000029',
      categoryId: 'cat-2',
      categoryName: 'Mercearia',
      unit: 'un',
      costPrice: 120,
      salePrice: 165,
      stock: 7,
      minStock: 12,
      taxRate: 16,
      active: true,
    },
    {
      id: 'prd-3',
      name: 'Água Mineral 1.5L',
      sku: 'AGU-015',
      barcode: '5601001000036',
      categoryId: 'cat-1',
      categoryName: 'Bebidas',
      unit: 'un',
      costPrice: 25,
      salePrice: 45,
      stock: 96,
      minStock: 24,
      taxRate: 16,
      active: true,
    },
    {
      id: 'prd-4',
      name: 'Pão Integral',
      sku: 'PAO-001',
      categoryId: 'cat-4',
      categoryName: 'Padaria',
      unit: 'un',
      costPrice: 18,
      salePrice: 35,
      stock: 22,
      minStock: 8,
      taxRate: 0,
      active: true,
    },
    {
      id: 'prd-5',
      name: 'Sabonete Natural 125g',
      sku: 'SAB-125',
      categoryId: 'cat-3',
      categoryName: 'Higiene',
      unit: 'un',
      costPrice: 32,
      salePrice: 60,
      stock: 5,
      minStock: 10,
      taxRate: 16,
      active: true,
    },
    {
      id: 'prd-6',
      name: 'Entrega ao Domicílio',
      sku: 'SRV-001',
      unit: 'serv',
      costPrice: 0,
      salePrice: 150,
      stock: 0,
      minStock: 0,
      taxRate: 16,
      isService: true,
      active: true,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cus-1',
      name: 'Mariana Nhaca',
      phone: '+258 84 312 4501',
      email: 'mariana.nhaca@exemplo.mz',
      nuit: '400123456',
      points: 340,
      tier: 'silver',
      creditBalance: 0,
      totalSpent: 12450,
      consentMarketing: true,
    },
    {
      id: 'cus-2',
      name: 'Paulo Sitoe',
      phone: '+258 82 550 8821',
      email: 'paulo.sitoe@exemplo.mz',
      nuit: '400778899',
      points: 920,
      tier: 'gold',
      creditBalance: 1200,
      totalSpent: 34800,
      consentMarketing: true,
    },
    {
      id: 'cus-3',
      name: 'Helena Mondlane',
      phone: '+258 86 219 3340',
      points: 115,
      tier: 'bronze',
      creditBalance: 0,
      totalSpent: 4350,
      consentMarketing: false,
    },
    {
      id: 'cus-4',
      name: 'Carlos Cossa',
      phone: '+258 87 401 9912',
      email: 'carlos.cossa@exemplo.mz',
      nuit: '401002233',
      points: 1850,
      tier: 'vip',
      creditBalance: 0,
      totalSpent: 68900,
      consentMarketing: true,
    },
  ];

  const branches: Branch[] = [
    {
      id: 'br-1',
      name: 'Loja Polana',
      code: 'FIL-01',
      address: 'Av. Julius Nyerere, 412, Maputo',
      warehouseName: 'Armazém Polana',
      active: true,
    },
    {
      id: 'br-2',
      name: 'Loja Matola',
      code: 'FIL-02',
      address: 'Av. Samora Machel, Matola',
      warehouseName: 'Armazém Matola',
      active: true,
    },
  ];

  const members: Member[] = [
    {
      id: 'mem-1',
      displayName: 'Tomás Curado',
      email: 'tomas@merceariapolana.mz',
      role: 'owner',
      permissions: ['*'],
      branchId: 'br-1',
      active: true,
    },
    {
      id: 'mem-2',
      displayName: 'Beatriz Mabjaia',
      email: 'beatriz@merceariapolana.mz',
      role: 'cashier',
      permissions: ['pos'],
      branchId: 'br-1',
      active: true,
    },
    {
      id: 'mem-3',
      displayName: 'Armando Chissano',
      email: 'armando@merceariapolana.mz',
      role: 'stock_manager',
      permissions: ['stock'],
      branchId: 'br-2',
      active: true,
    },
  ];

  const sales: Sale[] = [0, 1, 2, 3, 4, 5].map((daysAgo, idx) => {
    const prod = products[idx % products.length];
    const qty = idx + 1;
    const total = prod.salePrice * qty;
    const cust = customers[idx % customers.length];
    return {
      id: `sale-${idx + 1}`,
      receiptNumber: `RC-2026-00${idx + 10}`,
      clientOperationId: `op-demo-${idx + 1}`,
      branchId: 'br-1',
      sessionId: 'ses-1',
      customerId: cust.id,
      customerName: cust.name,
      cashierUid: 'u-demo',
      cashierName: idx % 2 === 0 ? 'Beatriz Mabjaia' : 'Tomás Curado',
      items: [
        {
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit,
          quantity: qty,
          unitPrice: prod.salePrice,
          unitCost: prod.costPrice,
          discount: 0,
          taxRate: prod.taxRate,
          lineTotal: total,
        },
      ],
      subtotal: total,
      discountTotal: 0,
      taxTotal: Number(((total * 16) / 116).toFixed(2)),
      total,
      paidTotal: total,
      balanceDue: 0,
      paymentMethod: idx % 3 === 0 ? 'mpesa' : idx % 3 === 1 ? 'cash' : 'emola',
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: isoDaysAgo(daysAgo, 9 + idx),
    };
  });

  const registers: CashRegister[] = [
    { id: 'reg-1', name: 'Caixa 01 — Principal', code: 'CX-01', branchId: 'br-1', activeSessionId: 'ses-1', status: 'open' },
    { id: 'reg-2', name: 'Caixa 02 — Rápida', code: 'CX-02', branchId: 'br-1', status: 'closed' },
  ];

  const sessions: CashSession[] = [
    {
      id: 'ses-1',
      registerId: 'reg-1',
      registerName: 'Caixa 01 — Principal',
      branchId: 'br-1',
      openedByUid: 'u-demo',
      openedByName: 'Beatriz Mabjaia',
      openingFloat: 5000,
      cashSales: 1650,
      cashIn: 500,
      cashOut: 200,
      expectedCash: 6950,
      status: 'open',
      openedAt: isoDaysAgo(0, 8),
    },
  ];

  return {
    orgPatch: { name: 'Mercearia Polana Central', currency: 'MZN', sector: 'retail' },
    branches,
    members,
    categories,
    products,
    registers,
    sessions,
    cashMovements: [
      {
        id: 'cm-1',
        sessionId: 'ses-1',
        type: 'in',
        amount: 500,
        reason: 'Reforço de trocos',
        createdByUid: 'u-demo',
        createdByName: 'Tomás Curado',
        createdAt: isoDaysAgo(0, 9),
      },
    ],
    sales,
    stockMovements: [
      {
        id: 'sm-1',
        productId: 'prd-1',
        productName: 'Arroz Nacional 5kg',
        branchId: 'br-1',
        type: 'in',
        quantityDelta: 50,
        previousStock: 0,
        newStock: 50,
        reason: 'Entrada inicial',
        createdByUid: 'u-demo',
        createdByName: 'Armando Chissano',
        createdAt: isoDaysAgo(2, 11),
      },
    ],
    suppliers: [
      { id: 'sup-1', name: 'Distribuidora Save Lda', nuit: '400555666', phone: '+258 84 900 1122', balance: 0 },
    ],
    purchaseOrders: [],
    customers,
    expenses: [
      {
        id: 'exp-1',
        category: 'Energia',
        description: 'Fatura EDM Loja Polana',
        amount: 4200,
        status: 'paid',
        paymentMethod: 'transfer',
        branchId: 'br-1',
        createdByUid: 'u-demo',
        createdAt: isoDaysAgo(3, 14),
      },
    ],
    fiscalProfile: {
      legalName: 'Mercearia Polana Central Lda',
      nuit: '400999888',
      taxRegime: 'geral',
      ivaRate: 16,
      seriesPrefix: 'FT',
      certificationState: 'pending_validation',
    },
    fiscalDocs: [],
    sectorRecords: [
      {
        id: 'sec-1',
        sector: 'retail',
        kind: 'encomenda',
        title: 'Encomenda semanal — Restaurante Costa do Sol',
        status: 'Em preparação',
        customerName: 'Paulo Sitoe',
        assignee: 'Armando Chissano',
        total: 6850,
        createdByUid: 'u-demo',
        createdAt: isoDaysAgo(0, 10),
      },
    ],
    devices: [
      { id: 'dev-1', name: 'Impressora Balcão 80mm', type: 'thermal_printer', connection: 'USB', status: 'connected' },
    ],
    paymentConfigs: [
      { id: 'pc-1', provider: 'cash', enabled: true, environment: 'production', status: 'ready' },
      { id: 'pc-2', provider: 'mpesa', enabled: true, environment: 'sandbox', status: 'ready' },
    ],
    auditLogs: [
      {
        id: 'aud-1',
        action: 'sale.create',
        entityType: 'sale',
        entityId: 'sale-1',
        actorUid: 'u-demo',
        actorName: 'Beatriz Mabjaia',
        summary: 'Venda RC-2026-0010 concluída via M-Pesa',
        createdAt: isoDaysAgo(0, 11),
      },
    ],
    offlineSales: [],
  };
}

function buildWorstDataset(): BreakUiDataset {
  const categories: Category[] = [
    { id: 'wc-1', name: 'Produtos Importados de Origem Controlada e Alta Qualidade' },
    { id: 'wc-2', name: 'Mercearia Biológica Sem Glúten & Vegan' },
    { id: 'wc-3', name: 'Bebidas Artesanais, Vinhos Reserva & Destilados' },
    { id: 'wc-4', name: 'Phở & Đặc sản Việt Nam 🌶️' },
    { id: 'wc-5', name: 'منتجات الألبان والأجبان' },
    { id: 'wc-6', name: 'X' },
    { id: 'wc-7', name: 'Congelados Industriais Caixa 24kg' },
    { id: 'wc-8', name: 'Higiene Pessoal & Dermocosmética' },
    { id: 'wc-9', name: 'Electrónica de Consumo & Acessórios' },
    { id: 'wc-10', name: 'Padaria & Pastelaria Fina' },
    { id: 'wc-11', name: 'Charcutaria Ibérica Curada' },
    { id: 'wc-12', name: 'Consumíveis de Escritório' },
    { id: 'wc-13', name: 'Ferramentas & Bricolage' },
    { id: 'wc-14', name: 'Produtos Veterinários' },
  ];

  const products: Product[] = [
    {
      id: 'wp-1',
      name: 'Azeite Virgem Extra Prensado a Frio Reserva Especial do Douro — Garrafa Escura 750mL (Edição Limitada 2026)',
      sku: 'AZEITE-DOURO-750',
      barcode: '5601234567890',
      categoryId: 'wc-1',
      categoryName: 'Produtos Importados de Origem Controlada e Alta Qualidade',
      variants: '750mL · Embalagem de presente · Lote 2026-A · Validade 12/2028',
      unit: 'garrafa',
      costPrice: 680.5,
      salePrice: 1290.99,
      stock: 4,
      minStock: 12,
      taxRate: 16,
      active: true,
    },
    {
      id: 'wp-2',
      name: 'Cabaz Empresarial Natalício Premium',
      sku: 'EAN-5601234567890-LOT-2026-MAPUTO-ARM02-SEC09-PALETE044',
      barcode: 'EAN-5601234567890-LOT-2026-MAPUTO-ARM02-SEC09-PALETE044',
      categoryId: 'wc-2',
      categoryName: 'Mercearia Biológica Sem Glúten & Vegan',
      unit: 'caixa',
      costPrice: 12345.67,
      salePrice: 24999.95,
      stock: 123456.78,
      minStock: 5,
      taxRate: 16,
      active: true,
    },
    {
      id: 'wp-3',
      name: 'A',
      unit: 'u',
      costPrice: 0,
      salePrice: 0,
      stock: 0,
      minStock: 1,
      taxRate: 0,
      active: true,
    },
    {
      id: 'wp-4',
      name: 'Item sem categoria nem código nem variante',
      unit: 'un',
      costPrice: 50,
      salePrice: 50,
      stock: 10,
      minStock: 10,
      taxRate: 16,
      active: true,
    },
    {
      id: 'wp-5',
      name: 'Phở bò đặc biệt 🌶️🔥 — Nước dùng truyền thống 24 giờ',
      sku: 'PHO-VN-24H',
      categoryId: 'wc-4',
      categoryName: 'Phở & Đặc sản Việt Nam 🌶️',
      unit: 'un',
      costPrice: 180,
      salePrice: 450,
      stock: 2,
      minStock: 8,
      taxRate: 16,
      active: true,
    },
    {
      id: 'wp-6',
      name: 'شاي بالنعناع المغربي — علبة معدنية فاخرة',
      sku: 'TEA-AR-01',
      categoryId: 'wc-5',
      categoryName: 'منتجات الألبان والأجبان',
      unit: 'un',
      costPrice: 200,
      salePrice: 380,
      stock: 18,
      minStock: 5,
      taxRate: 16,
      active: true,
    },
    {
      id: 'wp-7',
      name: 'Сыр российский премиум wyдержанный 45%',
      sku: 'CHEESE-RU-45',
      unit: 'kg',
      costPrice: 1234567.89,
      salePrice: 9876543.99,
      stock: -14,
      minStock: 2,
      taxRate: 16,
      active: true,
    },
    {
      id: 'wp-8',
      name: 'Açúcar & Mel <b>Orgânico</b> <script>alert(1)</script>',
      sku: 'MEL-HTML-01',
      imageUrl: 'https://invalid.example.test/broken-product-image.jpg',
      unit: 'frasco',
      costPrice: 95,
      salePrice: 210,
      stock: 3,
      minStock: 10,
      taxRate: 16,
      active: true,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'wcus-1',
      name: 'Aleksandra Wiśniewska-Kowalczyk de Albuquerque e Vasconcelos',
      phone: '+258 84 999 888 7776',
      email: 'aleksandra.wisniewska-kowalczyk@northwind-industries-holdings.example.com',
      nuit: '40012345678901234',
      points: 128400,
      tier: 'vip',
      creditBalance: 450000.75,
      totalSpent: 12450890.5,
      consentMarketing: true,
    },
    {
      id: 'wcus-2',
      name: 'Jo',
      points: 0,
      tier: 'bronze',
      creditBalance: 0,
      totalSpent: 0,
      consentMarketing: false,
    },
    {
      id: 'wcus-3',
      name: 'Bartholomew Fitzgerald',
      email: 'bartholomew.fitzgerald.senior.procurement@northwind-industries-holdings.example.com',
      points: 999999,
      tier: 'gold',
      creditBalance: 9876543.21,
      totalSpent: 45987654.99,
      consentMarketing: true,
    },
    {
      id: 'wcus-4',
      name: 'Nguyễn Thị Phương Thảo 🌺 — khách hàng thân thiết',
      phone: '+84 912 345 678',
      points: 42,
      tier: 'silver',
      creditBalance: 0,
      totalSpent: 2100.5,
      consentMarketing: true,
    },
    {
      id: 'wcus-5',
      name: 'خالد عبد الرحمن المنصور',
      nuit: '900887766',
      points: 1205,
      tier: 'gold',
      creditBalance: 12500,
      totalSpent: 88200,
      consentMarketing: false,
    },
  ];

  const branches: Branch[] = [
    {
      id: 'wbr-1',
      name: 'Centro de Distribuição Interprovincial Sul — Armazém Principal Maputo/Matola',
      code: 'FIL-INTERPROV-MZ-001-SUL',
      address: 'Estrada Nacional Nº 1, Km 18, Parque Industrial de Beluluane, Pavilhão 14B, Matola, Província de Maputo',
      warehouseName: 'Armazém Frigorífico + Secos Bloco C (Capacidade 4.200 paletes)',
      active: true,
    },
    {
      id: 'wbr-2',
      name: 'X',
      code: 'F2',
      active: false,
    },
  ];

  const members: Member[] = [
    {
      id: 'wmem-1',
      displayName: 'Aleksandra Wiśniewska-Kowalczyk',
      email: 'bartholomew.fitzgerald.senior.procurement@northwind-industries-holdings.example.com',
      role: 'manager',
      permissions: ['*'],
      branchId: 'wbr-1',
      active: true,
    },
    {
      id: 'wmem-2',
      displayName: 'Jo',
      role: 'cashier',
      permissions: ['pos'],
      branchId: 'wbr-2',
      active: false,
    },
    {
      id: 'wmem-3',
      displayName: 'محمد بن علي السعيد',
      email: 'very.long.unbreakable.account.address.for.branch.operations@sub.domain.enterprise-retail.example.mz',
      role: 'accountant',
      permissions: ['finance'],
      branchId: 'wbr-1',
      active: true,
    },
  ];

  const sales: Sale[] = [
    {
      id: 'ws-1',
      receiptNumber: 'RC-2026-FIL-INTERPROV-0000999888777',
      clientOperationId: 'op-worst-1',
      branchId: 'wbr-1',
      sessionId: 'wses-1',
      customerId: 'wcus-1',
      customerName: 'Aleksandra Wiśniewska-Kowalczyk de Albuquerque e Vasconcelos',
      cashierUid: 'u-worst',
      cashierName: 'bartholomew.fitzgerald.senior.procurement@northwind-industries-holdings.example.com',
      items: [
        {
          productId: 'wp-7',
          productName: products[6].name,
          unit: 'kg',
          quantity: 2,
          unitPrice: 9876543.99,
          unitCost: 1234567.89,
          discount: 0,
          taxRate: 16,
          lineTotal: 19753087.98,
        },
        {
          productId: 'wp-1',
          productName: products[0].name,
          unit: 'garrafa',
          quantity: 12,
          unitPrice: 1290.99,
          unitCost: 680.5,
          discount: 100,
          taxRate: 16,
          lineTotal: 15391.88,
        },
      ],
      subtotal: 19768479.86,
      discountTotal: 100,
      taxTotal: 2726686.88,
      total: 19768479.86,
      paidTotal: 12500000,
      balanceDue: 7268479.86,
      paymentMethod: 'transfer',
      paymentStatus: 'partial',
      status: 'partial',
      createdAt: isoDaysAgo(0, 14),
    },
    {
      id: 'ws-2',
      receiptNumber: 'RC-2026-0002',
      clientOperationId: 'op-worst-2',
      customerId: 'wcus-2',
      customerName: 'Jo',
      cashierUid: 'u-worst',
      cashierName: 'Jo',
      items: [
        {
          productId: 'wp-3',
          productName: 'A',
          unit: 'u',
          quantity: 1,
          unitPrice: 0,
          unitCost: 0,
          discount: 0,
          taxRate: 0,
          lineTotal: 0,
        },
      ],
      subtotal: 0,
      discountTotal: 0,
      taxTotal: 0,
      total: 0,
      paidTotal: 0,
      balanceDue: 0,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: isoDaysAgo(1, 11),
    },
    {
      id: 'ws-3',
      receiptNumber: 'RC-2026-0003',
      clientOperationId: 'op-worst-3',
      customerName: 'Phở bò đặc biệt 🌶️🔥 — Clientes Corporativos',
      cashierUid: 'u-worst',
      cashierName: 'محمد بن علي السعيد',
      items: [
        {
          productId: 'wp-2',
          productName: products[1].name,
          unit: 'caixa',
          quantity: 500,
          unitPrice: 24999.95,
          unitCost: 12345.67,
          discount: 0,
          taxRate: 16,
          lineTotal: 12499975,
        },
      ],
      subtotal: 12499975,
      discountTotal: 0,
      taxTotal: 1724134.48,
      total: 12499975,
      paidTotal: 12499975,
      balanceDue: 0,
      paymentMethod: 'mpesa',
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: isoDaysAgo(2, 16),
    },
  ];

  const registers: CashRegister[] = [
    {
      id: 'wreg-1',
      name: 'Terminal de Caixa Principal do Piso Superior — Atendimento Corporativo e Exportação',
      code: 'CX-CORP-999-EXP',
      branchId: 'wbr-1',
      activeSessionId: 'wses-1',
      status: 'open',
    },
  ];

  const sessions: CashSession[] = [
    {
      id: 'wses-1',
      registerId: 'wreg-1',
      registerName: registers[0].name,
      branchId: 'wbr-1',
      openedByUid: 'u-worst',
      openedByName: 'Aleksandra Wiśniewska-Kowalczyk',
      openingFloat: 1500000,
      cashSales: 7945210.5,
      cashIn: 250000,
      cashOut: 750000,
      expectedCash: 8945210.5,
      status: 'open',
      openedAt: isoDaysAgo(0, 7),
    },
  ];

  const stockMovements: StockMovement[] = [
    {
      id: 'wsm-1',
      productId: 'wp-7',
      productName: products[6].name,
      branchId: 'wbr-1',
      type: 'adjustment',
      quantityDelta: -12500,
      previousStock: 12486,
      newStock: -14,
      reason: 'Divergência grave detetada no inventário físico anual da câmara frigorífica Bloco C após falha energética prolongada',
      createdByUid: 'u-worst',
      createdByName: 'Aleksandra Wiśniewska-Kowalczyk',
      createdAt: isoDaysAgo(0, 12),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'waud-1',
      action: 'inventory.adjustment',
      entityType: 'product',
      entityId: 'wp-7',
      actorUid: 'u-worst',
      actorName: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      summary: 'Ajuste crítico de stock em EAN-5601234567890-LOT-2026-MAPUTO-ARM02-SEC09-PALETE044: -12500 unidades (motivo registado sem truncagem)',
      createdAt: isoDaysAgo(0, 12),
    },
  ];

  const devices: Device[] = [
    {
      id: 'wdev-1',
      name: 'Impressora Térmica Industrial de Etiquetas e Recibos Balcão Central 80mm/112mm',
      type: 'thermal_printer',
      status: 'error',
    },
  ];

  const sectorRecords: SectorRecord[] = [
    {
      id: 'wsec-1',
      sector: 'retail',
      kind: 'encomenda',
      title: 'Entrega de equipamentos e consumíveis para clínica internacional — sem dados de contacto',
      status: 'Pendente',
      total: 9876543.99,
      notes: 'Referência interna: https://portal.northwind-industries-holdings.example.com/orders/2026/00001234567890-urgent',
      createdByUid: 'u-worst',
      createdAt: isoDaysAgo(0, 9),
    },
  ];

  const offlineSales: OfflineSaleEntry[] = [
    {
      clientOperationId: 'off-worst-1',
      orgId: 'org-worst',
      createdAtIso: isoDaysAgo(0, 13),
      status: 'pending',
      payload: { total: 450, paymentMethod: 'cash', items: [] },
    },
  ];

  return {
    orgPatch: {
      name: 'Sociedade Comercial & Distribuidora Interprovincial do Índico Lda — Matriz Maputo',
      currency: 'MZN',
      sector: 'retail',
    },
    branches,
    members,
    categories,
    products,
    registers,
    sessions,
    cashMovements: [],
    sales,
    stockMovements,
    suppliers: [],
    purchaseOrders: [],
    customers,
    expenses: [
      {
        id: 'wexp-1',
        category: 'Logística & Alfândega',
        description: 'Desembaraço aduaneiro contentor 40HC Porto de Maputo',
        amount: 3450000.75,
        status: 'pending',
        branchId: 'wbr-1',
        createdByUid: 'u-worst',
        createdAt: isoDaysAgo(1, 15),
      },
    ],
    fiscalProfile: {
      legalName: 'Sociedade Comercial & Distribuidora Interprovincial do Índico Lda',
      nuit: '40012345678901234',
      taxRegime: 'geral',
      ivaRate: 16,
      seriesPrefix: 'FT-INT-2026',
      certificationState: 'pending_validation',
    },
    fiscalDocs: [],
    sectorRecords,
    devices,
    paymentConfigs: [
      { id: 'wpc-1', provider: 'cash', enabled: true, environment: 'production', status: 'ready' },
    ],
    auditLogs,
    offlineSales,
  };
}

function buildEmptyDataset(): BreakUiDataset {
  return {
    orgPatch: { name: 'Loja Vazia (Teste)' },
    branches: [],
    members: [],
    categories: [],
    products: [],
    registers: [],
    sessions: [],
    cashMovements: [],
    sales: [],
    stockMovements: [],
    suppliers: [],
    purchaseOrders: [],
    customers: [],
    expenses: [],
    fiscalProfile: null,
    fiscalDocs: [],
    sectorRecords: [],
    devices: [],
    paymentConfigs: [],
    auditLogs: [],
    offlineSales: [],
  };
}

function buildOneDataset(): BreakUiDataset {
  const base = buildDemoDataset();
  return {
    orgPatch: { name: 'Mercearia Singular' },
    branches: base.branches.slice(0, 1),
    members: base.members.slice(0, 1),
    categories: base.categories.slice(0, 1),
    products: base.products.slice(0, 1),
    registers: base.registers.slice(0, 1),
    sessions: base.sessions.slice(0, 1),
    cashMovements: base.cashMovements.slice(0, 1),
    sales: base.sales.slice(0, 1),
    stockMovements: base.stockMovements.slice(0, 1),
    suppliers: base.suppliers.slice(0, 1),
    purchaseOrders: [],
    customers: base.customers.slice(0, 1),
    expenses: base.expenses.slice(0, 1),
    fiscalProfile: base.fiscalProfile,
    fiscalDocs: [],
    sectorRecords: base.sectorRecords.slice(0, 1),
    devices: base.devices.slice(0, 1),
    paymentConfigs: base.paymentConfigs.slice(0, 1),
    auditLogs: base.auditLogs.slice(0, 1),
    offlineSales: [
      {
        clientOperationId: 'off-one-1',
        orgId: 'org-one',
        createdAtIso: isoDaysAgo(0, 12),
        status: 'pending',
        payload: { total: 420, paymentMethod: 'cash', items: [] },
      },
    ],
  };
}

function buildHugeDataset(): BreakUiDataset {
  const base = buildDemoDataset();
  const categories: Category[] = Array.from({ length: 24 }, (_, i) => ({
    id: `hcat-${i + 1}`,
    name: `Categoria ${String(i + 1).padStart(2, '0')} — Linha Geral`,
    sortOrder: i + 1,
  }));

  const products: Product[] = Array.from({ length: 1000 }, (_, i) => {
    const cat = categories[i % categories.length];
    const cost = 20 + ((i * 17) % 900);
    const sale = Math.round(cost * 1.38);
    return {
      id: `hprd-${i + 1}`,
      name: `Produto Comercial ${String(i + 1).padStart(4, '0')} (${cat.name.slice(0, 12)})`,
      sku: `SKU-${String(i + 1).padStart(5, '0')}`,
      barcode: `560${String(1000000000 + i)}`,
      categoryId: cat.id,
      categoryName: cat.name,
      unit: i % 5 === 0 ? 'kg' : 'un',
      costPrice: cost,
      salePrice: sale,
      stock: i % 11 === 0 ? 2 : 20 + (i % 150),
      minStock: 10,
      taxRate: 16,
      active: true,
    };
  });

  const customers: Customer[] = Array.from({ length: 250 }, (_, i) => ({
    id: `hcus-${i + 1}`,
    name: `Cliente Registado ${String(i + 1).padStart(3, '0')}`,
    phone: `+258 84 ${String(100 + (i % 899))} ${String(1000 + ((i * 37) % 8999))}`,
    email: `cliente${i + 1}@exemplo.mz`,
    nuit: String(400000000 + i),
    points: (i * 115) % 15000,
    tier: i % 10 === 0 ? 'vip' : i % 4 === 0 ? 'gold' : i % 2 === 0 ? 'silver' : 'bronze',
    creditBalance: i % 7 === 0 ? (i * 250) % 25000 : 0,
    totalSpent: 1500 + ((i * 733) % 180000),
    consentMarketing: i % 2 === 0,
  }));

  const sales: Sale[] = Array.from({ length: 1000 }, (_, i) => {
    const p = products[i % products.length];
    const c = customers[i % customers.length];
    const qty = 1 + (i % 5);
    const total = p.salePrice * qty;
    return {
      id: `hsale-${i + 1}`,
      receiptNumber: `RC-2026-${String(i + 1).padStart(5, '0')}`,
      clientOperationId: `hop-${i + 1}`,
      branchId: 'br-1',
      sessionId: 'ses-1',
      customerId: c.id,
      customerName: c.name,
      cashierUid: 'u-huge',
      cashierName: i % 3 === 0 ? 'Beatriz Mabjaia' : i % 3 === 1 ? 'Tomás Curado' : 'Armando Chissano',
      items: [
        {
          productId: p.id,
          productName: p.name,
          unit: p.unit,
          quantity: qty,
          unitPrice: p.salePrice,
          unitCost: p.costPrice,
          discount: 0,
          taxRate: 16,
          lineTotal: total,
        },
      ],
      subtotal: total,
      discountTotal: 0,
      taxTotal: Number(((total * 16) / 116).toFixed(2)),
      total,
      paidTotal: total,
      balanceDue: 0,
      paymentMethod: i % 4 === 0 ? 'mpesa' : i % 4 === 1 ? 'cash' : i % 4 === 2 ? 'emola' : 'card',
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: isoDaysAgo(i % 7, 8 + (i % 12)),
    };
  });

  const stockMovements: StockMovement[] = Array.from({ length: 500 }, (_, i) => ({
    id: `hsm-${i + 1}`,
    productId: products[i % products.length].id,
    productName: products[i % products.length].name,
    branchId: 'br-1',
    type: i % 3 === 0 ? 'sale' : i % 3 === 1 ? 'in' : 'adjustment',
    quantityDelta: i % 3 === 0 ? -2 : 10,
    previousStock: 40,
    newStock: i % 3 === 0 ? 38 : 50,
    reason: `Movimento automático #${i + 1}`,
    createdByUid: 'u-huge',
    createdByName: 'Sistema',
    createdAt: isoDaysAgo(i % 14, 9 + (i % 10)),
  }));

  const auditLogs: AuditLog[] = Array.from({ length: 200 }, (_, i) => ({
    id: `haud-${i + 1}`,
    action: 'sale.create',
    entityType: 'sale',
    entityId: `hsale-${i + 1}`,
    actorUid: 'u-huge',
    actorName: 'Beatriz Mabjaia',
    summary: `Evento de auditoria registado #${i + 1} para validação de volume`,
    createdAt: isoDaysAgo(i % 10, 10 + (i % 8)),
  }));

  return {
    ...base,
    orgPatch: { name: 'Supermercado Mega Volume (1.000 linhas)' },
    categories,
    products,
    customers,
    sales,
    stockMovements,
    auditLogs,
  };
}

export function getBreakUiDataset(mode: Exclude<BreakUiMode, 'real'>): BreakUiDataset {
  switch (mode) {
    case 'demo':
      return buildDemoDataset();
    case 'worst':
      return buildWorstDataset();
    case 'empty':
      return buildEmptyDataset();
    case 'one':
      return buildOneDataset();
    case 'huge':
      return buildHugeDataset();
  }
}
