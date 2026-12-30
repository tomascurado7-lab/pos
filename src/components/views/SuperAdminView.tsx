import React, { useEffect, useState } from 'react';
import { formatMoney } from '../../lib/constants';
import {
  adminUpdateOrganizationStatus,
  listAllOrganizationsAdmin,
  listSaaSPlans,
  upsertSaaSPlan,
} from '../../lib/posService';
import type { Organization, PlanCode, SaaSPlan, SubscriptionStatus } from '../../types/pos';

export const SuperAdminView: React.FC = () => {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [plans, setPlans] = useState<SaaSPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [o, p] = await Promise.all([listAllOrganizationsAdmin(), listSaaSPlans()]);
      setOrgs(o);
      setPlans(p);
    } catch {
      setError('Acesso restrito ao Super Admin da plataforma.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const activeCount = orgs.filter((o) => o.subscriptionStatus === 'active' || o.subscriptionStatus === 'trial').length;
  const suspendedCount = orgs.filter((o) => o.subscriptionStatus === 'suspended').length;

  const handleUpdateOrg = async (org: Organization, planCode: PlanCode, status: SubscriptionStatus) => {
    await adminUpdateOrganizationStatus(org, planCode, status);
    setMsg(`Estabelecimento "${org.name}" atualizado.`);
    await load();
  };

  const handleSavePlanPrice = async (plan: SaaSPlan, price: number) => {
    await upsertSaaSPlan({ ...plan, monthlyPriceMzn: Math.max(0, price) });
    setMsg(`Plano ${plan.name} guardado.`);
    await load();
  };

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">A carregar consola global...</div>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-6 text-sm text-red-800 dark:text-red-200">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-slate-500">Administração SaaS · sem acesso indiscriminado a vendas privadas</p>
        <h1 className="mt-1 page-title font-bold">Super Admin</h1>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 text-xs text-emerald-900 dark:text-emerald-200">
          {msg}
        </div>
      )}

      <div className="pos-kpi-grid grid-cols-1 sm:grid-cols-3 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-slate-500">Total de organizações</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">{orgs.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Contas ativas / trial</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{activeCount}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Contas suspensas</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">{suspendedCount}</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Estabelecimentos registados</h2>
        </div>
        <div className="overflow-x-auto scrollbar-subtle">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                <th className="py-3 px-4 font-medium">Nome</th>
                <th className="py-3 px-4 font-medium">Setor</th>
                <th className="py-3 px-4 font-medium">Proprietário</th>
                <th className="py-3 px-4 font-medium">Plano</th>
                <th className="py-3 px-4 font-medium">Subscrição</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {orgs.map((o) => (
                <tr key={o.id}>
                  <td className="py-3 px-4 font-medium">{o.name}</td>
                  <td className="py-3 px-4 text-slate-500">{o.sector}</td>
                  <td className="py-3 px-4 text-slate-500">{o.ownerEmail || o.ownerId}</td>
                  <td className="py-3 px-4">
                    <select
                      value={o.planCode}
                      onChange={(e) => void handleUpdateOrg(o, e.target.value as PlanCode, o.subscriptionStatus)}
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    >
                      <option value="starter">Starter</option>
                      <option value="professional">Professional</option>
                      <option value="business">Business</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={o.subscriptionStatus}
                      onChange={(e) => void handleUpdateOrg(o, o.planCode, e.target.value as SubscriptionStatus)}
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    >
                      <option value="trial">Trial</option>
                      <option value="active">Ativa</option>
                      <option value="suspended">Suspensa</option>
                      <option value="cancelled">Cancelada</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {plans.map((p) => (
          <div key={p.id} className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
            <h3 className="text-sm font-semibold">{p.name}</h3>
            <p className="font-mono text-lg font-bold tabular-nums">{formatMoney(p.monthlyPriceMzn, 'MZN')}/mês</p>
            <p className="text-[11px] text-slate-500">
              {p.maxBranches} filiais · {p.maxTerminals} caixas · {p.maxUsers} utilizadores
            </p>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <input
                type="number"
                defaultValue={p.monthlyPriceMzn}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v !== p.monthlyPriceMzn) {
                    void handleSavePlanPrice(p, v);
                  }
                }}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
