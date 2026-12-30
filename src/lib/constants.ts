import type { PaymentMethod, PlanCode, UserRole } from '../types/pos';

export interface SectorConfig {
  id: string;
  label: string;
  defaultModules: string[];
  specializedLabel?: string;
  specializedKind?: string;
  specializedPlaceholder?: string;
  units: string[];
}

export const SECTORS: SectorConfig[] = [
  { id: 'supermercado', label: 'Supermercado', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance', 'fiscal'], units: ['un', 'kg', 'g', 'L', 'mL', 'cx', 'pack'] },
  { id: 'minimercado', label: 'Minimercado', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance'], units: ['un', 'kg', 'L', 'cx', 'pack'] },
  { id: 'loja_roupa', label: 'Loja de roupa', defaultModules: ['pos', 'scanner', 'stock', 'customers', 'finance'], units: ['un', 'par', 'cj'] },
  { id: 'boutique', label: 'Boutique', defaultModules: ['pos', 'scanner', 'stock', 'customers', 'finance'], units: ['un', 'par', 'cj'] },
  { id: 'eletronica', label: 'Eletrónica', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance', 'fiscal'], units: ['un', 'cx', 'kit'] },
  { id: 'restaurante', label: 'Restaurante', defaultModules: ['pos', 'stock', 'purchases', 'customers', 'finance', 'sector'], specializedLabel: 'Mesas e Cozinha', specializedKind: 'table_order', specializedPlaceholder: 'Ex: Mesa 04 — 3 pessoas', units: ['un', 'prato', 'kg', 'g', 'L', 'mL'] },
  { id: 'bar', label: 'Bar', defaultModules: ['pos', 'stock', 'customers', 'finance', 'sector'], specializedLabel: 'Mesas e Comandas', specializedKind: 'bar_tab', specializedPlaceholder: 'Ex: Balcão 02 — Grupo Carlos', units: ['un', 'garrafa', 'copo', 'L', 'mL'] },
  { id: 'cafe', label: 'Café', defaultModules: ['pos', 'stock', 'customers', 'finance', 'sector'], specializedLabel: 'Pedidos e Balcão', specializedKind: 'cafe_order', specializedPlaceholder: 'Ex: Mesa 01 — Para levar', units: ['un', 'chavena', 'kg', 'g', 'L'] },
  { id: 'barbearia', label: 'Barbearia', defaultModules: ['pos', 'customers', 'finance', 'sector'], specializedLabel: 'Agendamentos e Profissionais', specializedKind: 'appointment', specializedPlaceholder: 'Ex: Corte + Barba — 14:30', units: ['serv', 'un'] },
  { id: 'salao', label: 'Salão de beleza', defaultModules: ['pos', 'stock', 'customers', 'finance', 'sector'], specializedLabel: 'Agendamentos e Comissões', specializedKind: 'appointment', specializedPlaceholder: 'Ex: Tranças — 10:00', units: ['serv', 'un', 'frasco'] },
  { id: 'materiais_construcao', label: 'Materiais de construção', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance', 'sector', 'fiscal'], specializedLabel: 'Orçamentos e Entregas', specializedKind: 'quote', specializedPlaceholder: 'Ex: Obra Matola — Cimento e Ferro', units: ['un', 'm', 'm²', 'm³', 'kg', 'saco', 'L'] },
  { id: 'oficina', label: 'Oficina', defaultModules: ['pos', 'stock', 'purchases', 'customers', 'finance', 'sector'], specializedLabel: 'Ordens de Trabalho', specializedKind: 'work_order', specializedPlaceholder: 'Ex: Toyota Hilux AAA-123-MP — Revisão', units: ['serv', 'un', 'hora', 'L', 'kit'] },
  { id: 'distribuidora', label: 'Distribuidora', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance', 'fiscal'], units: ['cx', 'palete', 'un', 'kg', 'L'] },
  { id: 'papelaria', label: 'Papelaria', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance'], units: ['un', 'cx', 'resma', 'pack'] },
  { id: 'grossista', label: 'Grossista', defaultModules: ['pos', 'scanner', 'stock', 'purchases', 'customers', 'finance', 'fiscal'], units: ['cx', 'saco', 'palete', 'un', 'kg'] },
  { id: 'acessorios', label: 'Loja de acessórios', defaultModules: ['pos', 'scanner', 'stock', 'customers', 'finance'], units: ['un', 'par', 'kit'] },
  { id: 'servicos', label: 'Prestação de serviços', defaultModules: ['pos', 'customers', 'finance', 'fiscal'], units: ['serv', 'hora', 'dia', 'un'] },
];

export const ALL_MODULES = [
  { id: 'pos', label: 'Vendas POS' },
  { id: 'scanner', label: 'Scanner por Câmara' },
  { id: 'stock', label: 'Controlo de Stock' },
  { id: 'purchases', label: 'Compras e Fornecedores' },
  { id: 'customers', label: 'Clientes e Fidelização' },
  { id: 'finance', label: 'Financeiro e Despesas' },
  { id: 'fiscal', label: 'Módulo Fiscal AT' },
  { id: 'sector', label: 'Módulo Setorial' },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Proprietário',
  manager: 'Gerente',
  cashier: 'Caixa',
  attendant: 'Atendente',
  stock_manager: 'Responsável de Stock',
  buyer: 'Responsável de Compras',
  accountant: 'Contabilista',
  supervisor: 'Supervisor',
  kitchen: 'Responsável de Cozinha',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, string[]> = {
  owner: ['*'],
  manager: ['sell', 'discount', 'refund', 'products', 'stock', 'purchases', 'customers', 'cash', 'reports', 'sector'],
  cashier: ['sell', 'cash', 'customers'],
  attendant: ['sell', 'customers', 'sector'],
  stock_manager: ['products', 'stock', 'purchases'],
  buyer: ['purchases', 'stock', 'products'],
  accountant: ['reports', 'finance', 'fiscal'],
  supervisor: ['sell', 'discount', 'cash', 'reports', 'stock'],
  kitchen: ['sector'],
};

export const PAYMENT_METHODS: {
  id: Exclude<PaymentMethod, 'mixed'>;
  label: string;
  requiresExternalConfirmation: boolean;
  defaultStatus: 'ready' | 'pending_credentials' | 'disabled';
  note: string;
}[] = [
  { id: 'cash', label: 'Dinheiro', requiresExternalConfirmation: false, defaultStatus: 'ready', note: 'Liquidação imediata em caixa físico.' },
  { id: 'mpesa', label: 'M-Pesa', requiresExternalConfirmation: true, defaultStatus: 'pending_credentials', note: 'Requer contrato comercial Vodacom e credenciais no servidor.' },
  { id: 'emola', label: 'e-Mola', requiresExternalConfirmation: true, defaultStatus: 'pending_credentials', note: 'Requer credenciais oficiais Movitel configuradas no servidor.' },
  { id: 'mkesh', label: 'mKesh', requiresExternalConfirmation: true, defaultStatus: 'pending_credentials', note: 'Requer credenciais oficiais Tmcel configuradas no servidor.' },
  { id: 'card', label: 'Cartão bancário', requiresExternalConfirmation: false, defaultStatus: 'ready', note: 'Registo manual após confirmação no TPA físico.' },
  { id: 'transfer', label: 'Transferência bancária', requiresExternalConfirmation: true, defaultStatus: 'ready', note: 'Confirme o comprovativo antes de marcar como pago.' },
  { id: 'credit', label: 'Crédito autorizado', requiresExternalConfirmation: false, defaultStatus: 'ready', note: 'Associado à conta corrente do cliente.' },
];

export const DEFAULT_PLANS: {
  id: PlanCode;
  code: PlanCode;
  name: string;
  monthlyPriceMzn: number;
  maxBranches: number;
  maxTerminals: number;
  maxUsers: number;
  features: string[];
  active: boolean;
}[] = [
  {
    id: 'starter',
    code: 'starter',
    name: 'Starter',
    monthlyPriceMzn: 950,
    maxBranches: 1,
    maxTerminals: 1,
    maxUsers: 2,
    features: ['1 estabelecimento', '1 terminal principal', 'Vendas, produtos e caixa', 'Relatórios básicos'],
    active: true,
  },
  {
    id: 'professional',
    code: 'professional',
    name: 'Professional',
    monthlyPriceMzn: 2400,
    maxBranches: 2,
    maxTerminals: 4,
    maxUsers: 10,
    features: ['Funcionários e permissões', 'Scanner por câmara', 'Stock avançado', 'Clientes e fidelização'],
    active: true,
  },
  {
    id: 'business',
    code: 'business',
    name: 'Business',
    monthlyPriceMzn: 4900,
    maxBranches: 5,
    maxTerminals: 15,
    maxUsers: 35,
    features: ['Múltiplas filiais e armazéns', 'Módulos setoriais', 'Gestão financeira avançada', 'Exportação fiscal'],
    active: true,
  },
  {
    id: 'enterprise',
    code: 'enterprise',
    name: 'Enterprise',
    monthlyPriceMzn: 12000,
    maxBranches: 50,
    maxTerminals: 200,
    maxUsers: 500,
    features: ['Unidades ilimitadas', 'Gestão centralizada', 'Integrações personalizadas', 'Suporte prioritário'],
    active: true,
  },
];

export function formatMoney(value: number, currency = 'MZN'): string {
  const num = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat('pt-MZ', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${num.toFixed(2)} ${currency}`;
  }
}

export function formatDateTime(ts: unknown): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (typeof ts === 'string') {
    date = new Date(ts);
  } else if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    date = new Date(((ts as { seconds: number }).seconds) * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-MZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toDateObj(ts: unknown): Date | null {
  if (!ts) return null;
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return new Date(((ts as { seconds: number }).seconds) * 1000);
  }
  return null;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes('"') || str.includes(',') || str.includes(';') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = '\uFEFF' + [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const ptPluralRules = new Intl.PluralRules('pt-MZ');

export function pluralize(count: number, singular: string, plural: string): string {
  const n = Number.isFinite(count) ? count : 0;
  const formatted = formatNumber(n, 0);
  return `${formatted} ${ptPluralRules.select(n) === 'one' ? singular : plural}`;
}

export function formatNumber(value: number, maxFractionDigits = 2): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-MZ', {
    maximumFractionDigits: maxFractionDigits,
  }).format(num);
}

export function formatCompactNumber(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-MZ', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(num);
}

export const FIELD_LIMITS = {
  name: 140,
  shortCode: 48,
  barcode: 64,
  email: 160,
  phone: 32,
  nuit: 24,
  address: 200,
  notes: 600,
} as const;

