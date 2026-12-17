'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { hasPermission, type SessionUser } from '@/lib/auth/rbac';

interface ProductRow {
  id: number;
  sku: string;
  name: string;
  unitOfMeasure: string;
  unitPrice: string;
  taxRateName: string | null;
}

interface TaxRow {
  id: number;
  code: string;
  name: string;
  type: string;
  rate: string;
}

export function ProductsClient({ user }: { user: SessionUser }) {
  const { t } = useAppPreferences();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [taxes, setTaxes] = useState<TaxRow[]>([]);
  const [showProd, setShowProd] = useState(false);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    unitOfMeasure: 'unit',
    unitPrice: '0',
    taxRateId: '',
  });

  const load = () =>
    Promise.all([
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/tax-rates').then((r) => r.json()),
    ]).then(([p, tr]) => {
      setProducts(p.products ?? []);
      setTaxes(tr.taxRates ?? []);
    });

  useEffect(() => {
    load();
  }, []);

  const canWrite = hasPermission(user.role, 'products:write');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku: form.sku,
        name: form.name,
        unitOfMeasure: form.unitOfMeasure,
        unitPrice: Number(form.unitPrice),
        taxRateId: form.taxRateId ? Number(form.taxRateId) : null,
      }),
    });
    if (res.ok) {
      setShowProd(false);
      setForm({ sku: '', name: '', unitOfMeasure: 'unit', unitPrice: '0', taxRateId: '' });
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white tracking-tight">
            {t.products.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.products.subtitle}</p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowProd((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f2342] dark:bg-emerald-600 text-white text-sm font-semibold cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            <span>{t.products.newProduct}</span>
          </button>
        )}
      </div>

      {showProd && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.products.sku}</label>
            <input
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.products.name}</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.products.price}</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.products.tax}</label>
            <select
              value={form.taxRateId}
              onChange={(e) => setForm({ ...form, taxRateId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="">—</option>
              {taxes.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
            >
              {t.products.save}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">{t.products.sku}</th>
                  <th className="px-4 py-3">{t.products.name}</th>
                  <th className="px-4 py-3">{t.products.tax}</th>
                  <th className="px-4 py-3 text-right">{t.products.price}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{p.sku}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{p.name}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{p.taxRateName ?? '0%'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      ${Number(p.unitPrice).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-[#0f2342] dark:text-white">{t.products.taxesTitle}</h2>
          <div className="space-y-2">
            {taxes.map((tr) => (
              <div
                key={tr.id}
                className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{tr.name}</div>
                  <div className="text-xs font-mono text-slate-500">{tr.code}</div>
                </div>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {(Number(tr.rate) * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
