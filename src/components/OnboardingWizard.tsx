import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, LogOut } from 'lucide-react';
import { SECTORS } from '../lib/constants';
import { createOrganizationOnboarding } from '../lib/posService';
import type { Branch, CashRegister, Organization } from '../types/pos';
import { logOutUser } from '../lib/firebase';

interface OnboardingWizardProps {
  user: { uid: string; displayName: string; email: string };
  onComplete: (result: { org: Organization; branch: Branch; register: CashRegister }) => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ user, onComplete }) => {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [businessName, setBusinessName] = useState('');
  const [sectorId, setSectorId] = useState('supermercado');
  const [city, setCity] = useState('Maputo');
  const [phone, setPhone] = useState('');
  const [nuit, setNuit] = useState('');

  const [currency, setCurrency] = useState('MZN');
  const [country, setCountry] = useState('Moçambique');
  const [defaultTaxRate, setDefaultTaxRate] = useState('16');
  const [branchName, setBranchName] = useState('Loja Principal');
  const [registerName, setRegisterName] = useState('Caixa 01');

  const [prodName, setProdName] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodSalePrice, setProdSalePrice] = useState('');
  const [prodCostPrice, setProdCostPrice] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodUnit, setProdUnit] = useState('un');

  const selectedSector = SECTORS.find((s) => s.id === sectorId) ?? SECTORS[0];

  const handleFinish = async () => {
    if (businessName.trim().length < 2) {
      setError('Indique um nome de estabelecimento com pelo menos 2 caracteres.');
      setStep(1);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const result = await createOrganizationOnboarding({
        ownerUid: user.uid,
        ownerName: user.displayName,
        ownerEmail: user.email,
        businessName: businessName.trim(),
        sectorId,
        currency,
        country,
        city,
        phone,
        nuit,
        defaultTaxRate: Number(defaultTaxRate) || 0,
        branchName: branchName.trim() || 'Loja Principal',
        registerName: registerName.trim() || 'Caixa 01',
        firstProduct: prodName.trim()
          ? {
              name: prodName.trim(),
              barcode: prodBarcode.trim(),
              salePrice: Number(prodSalePrice) || 0,
              costPrice: Number(prodCostPrice) || 0,
              stock: Number(prodStock) || 0,
              unit: prodUnit,
            }
          : undefined,
      });
      onComplete(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? 'Não foi possível criar o estabelecimento. Confirme a ligação e tente novamente.'
          : 'Erro ao criar estabelecimento.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
        <span className="font-display text-lg font-bold tracking-tight truncate">POS UNIVERSAL</span>
        <button
          onClick={() => void logOutUser()}
          className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          Terminar sessão
        </button>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="mb-8">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configuração inicial · Passo {step} de 3
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight">
            {step === 1 && 'Criar o seu estabelecimento'}
            {step === 2 && 'Moeda, filial e caixa principal'}
            {step === 3 && 'Adicionar o primeiro produto (opcional)'}
          </h1>
          <div className="mt-4 flex gap-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  n <= step ? 'bg-slate-900 dark:bg-slate-100' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div key={step} className="animate-view-in space-y-6">
          {step === 1 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Nome do estabelecimento *
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Ex: Minimercado Central Maputo"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Cidade / Província
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Maputo, Matola, Beira..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Telefone (opcional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+258 84 000 0000"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    NUIT (opcional — poderá preencher depois no módulo fiscal)
                  </label>
                  <input
                    type="text"
                    value={nuit}
                    onChange={(e) => setNuit(e.target.value)}
                    placeholder="Ex: 400123456"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Selecione o setor comercial
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {SECTORS.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => {
                        setSectorId(s.id);
                        setProdUnit(s.units[0] || 'un');
                      }}
                      className={`press-scale text-left px-3 py-2.5 rounded-lg border text-xs font-medium ${
                        sectorId === s.id
                          ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  Módulos ativados automaticamente para <strong>{selectedSector.label}</strong>: {selectedSector.defaultModules.join(', ')}. Pode alterar a qualquer momento nas definições.
                </p>
              </div>
            </>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">País</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Moeda</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                >
                  <option value="MZN">MZN — Metical moçambicano</option>
                  <option value="ZAR">ZAR — Rand sul-africano</option>
                  <option value="USD">USD — Dólar americano</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="AOA">AOA — Kwanza angolano</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Taxa de imposto padrão configurável (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={defaultTaxRate}
                  onChange={(e) => setDefaultTaxRate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
                <p className="mt-1 text-xs text-slate-500">Confirme sempre com o seu contabilista e a legislação vigente.</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nome da filial principal</label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nome da primeira caixa / terminal</label>
                <input
                  type="text"
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nome do produto (pode deixar em branco e adicionar depois)</label>
                <input
                  type="text"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Ex: Água mineral 1.5L"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Código de barras</label>
                <input
                  type="text"
                  value={prodBarcode}
                  onChange={(e) => setProdBarcode(e.target.value)}
                  placeholder="EAN-13 / QR"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Unidade</label>
                <select
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                >
                  {selectedSector.units.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Preço de venda ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={prodSalePrice}
                  onChange={(e) => setProdSalePrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Preço de custo ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={prodCostPrice}
                  onChange={(e) => setProdCostPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Stock inicial</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          )}

          </div>

          {error && (
            <div className="animate-banner-in rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1 || submitting}
              className="press-scale inline-flex items-center justify-center gap-2 px-4 min-h-[44px] py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && businessName.trim().length < 2) {
                    setError('Indique um nome de estabelecimento com pelo menos 2 caracteres para avançar.');
                    return;
                  }
                  setError('');
                  setStep((s) => s + 1);
                }}
                className="press-scale inline-flex items-center justify-center gap-2 px-5 min-h-[44px] py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"
              >
                Continuar
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleFinish()}
                disabled={submitting}
                className="press-scale inline-flex items-center justify-center gap-2 px-5 min-h-[44px] py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {submitting ? 'A criar estabelecimento...' : 'Concluir e abrir POS'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
