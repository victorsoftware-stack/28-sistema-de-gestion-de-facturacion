'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, CheckCircle, Save } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { calculateInvoiceTotals, type GlobalDiscountType } from '@/lib/billing/calculator';

interface ClientOpt {
  id: number;
  name: string;
  taxId: string;
}

interface ProductOpt {
  id: number;
  sku: string;
  name: string;
  unitPrice: string;
  taxRateId: number | null;
}

interface TaxRateOpt {
  id: number;
  code: string;
  name: string;
  rate: string;
}

interface DraftLine {
  productId: number | null;
  description: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRateId: number | null;
}

export function InvoiceBuilderClient() {
  const router = useRouter();
  const { t } = useAppPreferences();
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [products, setProducts] = useState<ProductOpt[]>([]);
  const [taxRates, setTaxRates] = useState<TaxRateOpt[]>([]);

  const [type, setType] = useState<'invoice' | 'quote'>('invoice');
  const [clientId, setClientId] = useState<number>(0);
  const [paymentTerms, setPaymentTerms] = useState<'cash' | 'net_15' | 'net_30' | 'net_60'>('net_30');
  const [discountType, setDiscountType] = useState<GlobalDiscountType>('none');
  const [discountValue, setDiscountValue] = useState('0');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: null, description: '', quantity: '1', unitPrice: '0', discountPercent: '0', taxRateId: null },
  ]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/clients').then((r) => r.json()),
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/tax-rates').then((r) => r.json()),
    ]).then(([c, p, tr]) => {
      const cList = c.clients ?? [];
      const pList = p.products ?? [];
      const tList = tr.taxRates ?? [];
      setClients(cList);
      setProducts(pList);
      setTaxRates(tList);
      if (cList[0]) setClientId(cList[0].id);
      if (pList[0]) {
        setLines([
          {
            productId: pList[0].id,
            description: pList[0].name,
            quantity: '1',
            unitPrice: Number(pList[0].unitPrice).toFixed(2),
            discountPercent: '0',
            taxRateId: pList[0].taxRateId ?? tList[0]?.id ?? null,
          },
        ]);
      }
    });
  }, []);

  const preview = useMemo(() => {
    try {
      return calculateInvoiceTotals(
        lines.map((l) => {
          const rateObj = taxRates.find((r) => r.id === l.taxRateId);
          return {
            quantity: Number(l.quantity) || 0,
            unitPrice: Number(l.unitPrice) || 0,
            discountPercent: Number(l.discountPercent) || 0,
            taxRate: rateObj ? Number(rateObj.rate) : 0,
          };
        }),
        discountType,
        Number(discountValue) || 0,
      );
    } catch {
      return { lines: [], subtotal: '0.00', discountTotal: '0.00', taxTotal: '0.00', total: '0.00' };
    }
  }, [lines, taxRates, discountType, discountValue]);

  const handleSelectProduct = (idx: number, prodIdStr: string) => {
    const prodId = prodIdStr ? Number(prodIdStr) : null;
    const prod = products.find((p) => p.id === prodId);
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              productId: prodId,
              description: prod ? prod.name : l.description,
              unitPrice: prod ? Number(prod.unitPrice).toFixed(2) : l.unitPrice,
              taxRateId: prod?.taxRateId ?? l.taxRateId,
            }
          : l,
      ),
    );
  };

  const submitDoc = async (issueImmediately: boolean) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          clientId,
          paymentTerms,
          discountType,
          discountValue: Number(discountValue) || 0,
          notes,
          issueImmediately,
          lines: lines.map((l) => ({
            productId: l.productId,
            description: l.description,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
            discountPercent: Number(l.discountPercent) || 0,
            taxRateId: l.taxRateId,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Error');
        setSubmitting(false);
        return;
      }
      router.push(`/invoices/${data.invoice.id}`);
    } catch {
      setError('Network error');
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white tracking-tight">
          {t.nav.newInvoice}
        </h1>
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              {t.invoices.type}
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'invoice' | 'quote')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="invoice">{t.docTypes.invoice}</option>
              <option value="quote">{t.docTypes.quote}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              {t.invoices.client}
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.taxId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              {t.invoices.paymentTerms}
            </label>
            <select
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value as typeof paymentTerms)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="cash">{t.invoices.terms.cash}</option>
              <option value="net_15">{t.invoices.terms.net_15}</option>
              <option value="net_30">{t.invoices.terms.net_30}</option>
              <option value="net_60">{t.invoices.terms.net_60}</option>
            </select>
          </div>
        </div>

        {/* Lines */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0f2342] dark:text-white">{t.invoices.lines}</h2>
            <button
              type="button"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  {
                    productId: null,
                    description: '',
                    quantity: '1',
                    unitPrice: '0',
                    discountPercent: '0',
                    taxRateId: taxRates[0]?.id ?? null,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.invoices.addLine}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 items-end"
              >
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.invoices.product}
                  </label>
                  <select
                    value={line.productId ?? ''}
                    onChange={(e) => handleSelectProduct(idx, e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">—</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.invoices.description}
                  </label>
                  <input
                    type="text"
                    value={line.description}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>

                <div className="md:col-span-1">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.invoices.quantity}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.invoices.unitPrice}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={line.productId !== null}
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)),
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono disabled:opacity-60"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.invoices.taxRate}
                  </label>
                  <select
                    value={line.taxRateId ?? ''}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, taxRateId: e.target.value ? Number(e.target.value) : null } : l,
                        ),
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">0%</option>
                    {taxRates.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Discount & Notes + Totals */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {t.invoices.globalDiscount}
                </label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as GlobalDiscountType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="none">{t.invoices.discountTypes.none}</option>
                  <option value="percentage">{t.invoices.discountTypes.percentage}</option>
                  <option value="fixed">{t.invoices.discountTypes.fixed}</option>
                </select>
              </div>
              {discountType !== 'none' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {t.invoices.amount}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                {t.invoices.notes}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/60 rounded-xl p-5 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">{t.invoices.subtotal}</span>
              <span className="font-mono tabular-nums">${preview.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.invoices.discountTotal}</span>
              <span className="font-mono tabular-nums">-${preview.discountTotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.invoices.taxTotal}</span>
              <span className="font-mono tabular-nums">${preview.taxTotal}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-base font-bold text-[#0f2342] dark:text-emerald-400">
              <span>{t.invoices.grandTotal}</span>
              <span className="font-mono tabular-nums">${preview.total}</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitDoc(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{t.invoices.saveDraft}</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitDoc(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f2342] hover:bg-[#173564] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <CheckCircle className="w-4 h-4" />
            <span>{t.invoices.issueNow}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
