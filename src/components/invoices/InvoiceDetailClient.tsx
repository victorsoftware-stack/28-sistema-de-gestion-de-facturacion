'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileDown,
  Printer,
  CheckCircle,
  CreditCard,
  FileX,
  ArrowRightLeft,
  ExternalLink,
} from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { hasPermission, type SessionUser } from '@/lib/auth/rbac';
import { calculateBalanceDue } from '@/lib/billing/calculator';

interface DetailPayload {
  invoice: {
    id: number;
    number: string;
    type: 'invoice' | 'quote' | 'credit_note' | 'debit_note';
    status: string;
    issueDate: string;
    dueDate: string | null;
    currency: string;
    subtotal: string;
    discountTotal: string;
    taxTotal: string;
    total: string;
    amountPaid: string;
    verificationToken: string | null;
    notes: string | null;
  };
  client: {
    name: string;
    taxIdType: string;
    taxId: string;
    email: string | null;
    addressLine1: string | null;
    city: string | null;
    country: string | null;
  };
  company: {
    legalName: string;
    taxId: string;
    addressLine1: string;
    city: string;
    country: string;
    email: string;
  };
  lines: Array<{
    id: number;
    description: string;
    quantity: string;
    unitPrice: string;
    taxRateSnapshot: string;
    lineTax: string;
    lineTotal: string;
  }>;
  payments: Array<{
    id: number;
    receiptNumber: string;
    amount: string;
    method: string;
    reference: string | null;
    paidAt: string;
  }>;
}

export function InvoiceDetailClient({ invoiceId, user }: { invoiceId: number; user: SessionUser }) {
  const router = useRouter();
  const { t, locale } = useAppPreferences();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'transfer' | 'card' | 'cash' | 'paypal' | 'other'>('transfer');
  const [payRef, setPayRef] = useState('');
  const [showPay, setShowPay] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    if (res.ok) {
      const json = (await res.json()) as DetailPayload;
      setData(json);
      setPayAmount(calculateBalanceDue(json.invoice.total, json.invoice.amountPaid));
    }
  }, [invoiceId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/invoices/${invoiceId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: DetailPayload | null) => {
        if (active && json) {
          setData(json);
          setPayAmount(calculateBalanceDue(json.invoice.total, json.invoice.amountPaid));
        }
      });
    return () => {
      active = false;
    };
  }, [invoiceId]);

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">...</div>;
  }

  const { invoice, client, company, lines, payments } = data;
  const balance = calculateBalanceDue(invoice.total, invoice.amountPaid);

  const canIssue = hasPermission(user.role, 'invoices:issue') && invoice.status === 'draft';
  const canPay =
    hasPermission(user.role, 'payments:write') &&
    (invoice.type === 'invoice' || invoice.type === 'debit_note') &&
    ['issued', 'partially_paid', 'overdue'].includes(invoice.status) &&
    Number(balance) > 0;
  const canVoid =
    hasPermission(user.role, 'invoices:void') &&
    invoice.type === 'invoice' &&
    ['issued', 'partially_paid', 'paid', 'overdue'].includes(invoice.status);
  const canConvert =
    hasPermission(user.role, 'invoices:issue') &&
    invoice.type === 'quote' &&
    invoice.status === 'issued';

  const handleIssue = async () => {
    setError('');
    const res = await fetch(`/api/invoices/${invoice.id}/issue`, { method: 'POST' });
    if (res.ok) await load();
    else setError((await res.json()).error ?? 'Error');
  };

  const handleConvert = async () => {
    const res = await fetch(`/api/invoices/${invoice.id}/convert`, { method: 'POST' });
    if (res.ok) {
      const json = await res.json();
      router.push(`/invoices/${json.invoice.id}`);
    }
  };

  const handleCreditNote = async () => {
    const res = await fetch(`/api/invoices/${invoice.id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'credit_note', reason: `Anulación de ${invoice.number}` }),
    });
    if (res.ok) {
      const json = await res.json();
      router.push(`/invoices/${json.note.id}`);
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await fetch(`/api/invoices/${invoice.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: Number(payAmount), method: payMethod, reference: payRef }),
    });
    if (res.ok) {
      setShowPay(false);
      await load();
    } else {
      setError((await res.json()).error ?? 'Error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-mono font-bold text-[#0f2342] dark:text-white">{invoice.number}</h1>
          <StatusBadge status={invoice.status} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/invoices/${invoice.id}/pdf?lang=${locale}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileDown className="w-4 h-4 text-emerald-600" />
            <span>{t.invoices.pdf}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t.invoices.print}</span>
          </button>

          {canIssue && (
            <button
              type="button"
              onClick={handleIssue}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f2342] text-white text-xs font-semibold cursor-pointer"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{t.invoices.issueNow}</span>
            </button>
          )}
          {canConvert && (
            <button
              type="button"
              onClick={handleConvert}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>{t.invoices.convertToInvoice}</span>
            </button>
          )}
          {canPay && (
            <button
              type="button"
              onClick={() => setShowPay((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>{t.invoices.recordPayment}</span>
            </button>
          )}
          {canVoid && (
            <button
              type="button"
              onClick={handleCreditNote}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
            >
              <FileX className="w-4 h-4" />
              <span>{t.invoices.createCreditNote}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Payment Modal / Inline Form */}
      {showPay && (
        <form
          onSubmit={handlePayment}
          className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.invoices.amount}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={balance}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.invoices.method}</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              {Object.entries(t.invoices.methods).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.invoices.reference}</label>
            <input
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
          >
            {t.invoices.recordPayment}
          </button>
        </form>
      )}

      {/* Printable Document Sheet */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-lg font-bold text-[#0f2342] dark:text-white">{company.legalName}</div>
            <div className="text-xs text-slate-500">
              {company.taxId} · {company.addressLine1}, {company.city}
            </div>
            <div className="text-xs text-slate-500">{company.email}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
              {(t.docTypes as Record<string, string>)[invoice.type]}
            </div>
            <div className="text-xl font-mono font-bold text-[#0f2342] dark:text-white">{invoice.number}</div>
            <div className="text-xs text-slate-500">
              {t.invoices.issueDate}: {new Date(invoice.issueDate).toISOString().slice(0, 10)}
            </div>
            {invoice.dueDate && (
              <div className="text-xs text-slate-500">
                {t.invoices.dueDate}: {new Date(invoice.dueDate).toISOString().slice(0, 10)}
              </div>
            )}
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950/60 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase text-slate-500 mb-1">{t.invoices.client}</div>
          <div className="font-semibold text-slate-900 dark:text-white">{client.name}</div>
          <div className="text-xs text-slate-500">
            {client.taxIdType}: {client.taxId} · {client.email ?? ''}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t.invoices.description}</th>
                <th className="py-2 text-right">{t.invoices.quantity}</th>
                <th className="py-2 text-right">{t.invoices.unitPrice}</th>
                <th className="py-2 text-right">{t.invoices.taxRate}</th>
                <th className="py-2 text-right">{t.invoices.lineTotal}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 text-slate-800 dark:text-slate-200">{l.description}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{Number(l.quantity).toFixed(2)}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {invoice.currency} {Number(l.unitPrice).toFixed(2)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {(Number(l.taxRateSnapshot) * 100).toFixed(0)}%
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                    {invoice.currency} {Number(l.lineTotal).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 space-y-2 max-w-sm">
            {invoice.notes && <p>{invoice.notes}</p>}
            {invoice.verificationToken && (
              <Link
                href={`/verify/${invoice.verificationToken}`}
                className="no-print inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t.invoices.verifyLink}</span>
              </Link>
            )}
          </div>

          <div className="w-full sm:w-64 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">{t.invoices.subtotal}</span>
              <span className="font-mono tabular-nums">{invoice.currency} {invoice.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.invoices.discountTotal}</span>
              <span className="font-mono tabular-nums">-{invoice.currency} {invoice.discountTotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.invoices.taxTotal}</span>
              <span className="font-mono tabular-nums">{invoice.currency} {invoice.taxTotal}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 font-bold text-base">
              <span>{t.invoices.grandTotal}</span>
              <span className="font-mono tabular-nums">{invoice.currency} {invoice.total}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500">
              <span>{t.invoices.paid}</span>
              <span className="font-mono tabular-nums">{invoice.currency} {invoice.amountPaid}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <span>{t.invoices.balance}</span>
              <span className="font-mono tabular-nums">{invoice.currency} {balance}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment History */}
      {payments.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-sm font-bold text-[#0f2342] dark:text-white mb-3">
            {t.invoices.paymentHistory}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">{t.invoices.receipt}</th>
                  <th className="py-2">{t.invoices.method}</th>
                  <th className="py-2">{t.invoices.reference}</th>
                  <th className="py-2">{t.audit.date}</th>
                  <th className="py-2 text-right">{t.invoices.amount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 font-mono font-semibold">{p.receiptNumber}</td>
                    <td className="py-2">{(t.invoices.methods as Record<string, string>)[p.method] ?? p.method}</td>
                    <td className="py-2 text-slate-500">{p.reference ?? '—'}</td>
                    <td className="py-2 text-slate-500">{new Date(p.paidAt).toISOString().slice(0, 10)}</td>
                    <td className="py-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {invoice.currency} {p.amount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
