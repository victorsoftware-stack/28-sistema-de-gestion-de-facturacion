'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { FilePlus2, Download, Search, Eye, FileDown } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { hasPermission, type SessionUser } from '@/lib/auth/rbac';
import { calculateBalanceDue } from '@/lib/billing/calculator';

interface InvoiceRow {
  id: number;
  number: string;
  type: string;
  status: string;
  clientName: string;
  clientTaxId: string;
  issueDate: string;
  dueDate: string | null;
  currency: string;
  total: string;
  amountPaid: string;
}

export function InvoicesClient({ user }: { user: SessionUser }) {
  const { t, locale } = useAppPreferences();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status !== 'all') params.set('status', status);
    if (type !== 'all') params.set('type', type);
    fetch(`/api/invoices?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : { invoices: [] }))
      .then((data) => {
        if (active) {
          setInvoices(data.invoices ?? []);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [search, status, type]);

  const canWrite = hasPermission(user.role, 'invoices:write');
  const canExport = hasPermission(user.role, 'reports:export');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white tracking-tight">
            {t.invoices.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.invoices.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <a
              href="/api/reports/export?kind=invoices"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{t.invoices.exportCsv}</span>
            </a>
          )}
          {canWrite && (
            <Link
              href="/invoices/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f2342] hover:bg-[#173564] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{t.invoices.newBtn}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.invoices.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
        >
          <option value="all">{t.invoices.allStatuses}</option>
          {Object.entries(t.status).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
        >
          <option value="all">{t.invoices.allTypes}</option>
          {Object.entries(t.docTypes).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">...</div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.invoices.noResults}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{t.invoices.number}</th>
                  <th className="px-4 py-3">{t.invoices.type}</th>
                  <th className="px-4 py-3">{t.invoices.client}</th>
                  <th className="px-4 py-3">{t.invoices.issueDate}</th>
                  <th className="px-4 py-3">{t.invoices.status}</th>
                  <th className="px-4 py-3 text-right">{t.invoices.total}</th>
                  <th className="px-4 py-3 text-right">{t.invoices.balance}</th>
                  <th className="px-4 py-3 text-right">{t.invoices.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.map((inv) => {
                  const balance = calculateBalanceDue(inv.total, inv.amountPaid);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-[#0f2342] dark:text-sky-300">
                        <Link href={`/invoices/${inv.id}`} className="hover:underline">
                          {inv.number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {(t.docTypes as Record<string, string>)[inv.type] ?? inv.type}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">{inv.clientName}</div>
                        <div className="text-xs text-slate-500">{inv.clientTaxId}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(inv.issueDate).toISOString().slice(0, 10)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {inv.currency} {Number(inv.total).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                        {inv.currency} {balance}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/invoices/${inv.id}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title={t.invoices.view}
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          <a
                            href={`/api/invoices/${inv.id}/pdf?lang=${locale}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            title={t.invoices.pdf}
                          >
                            <FileDown className="w-4 h-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
