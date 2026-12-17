'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  Wallet,
  Clock,
  AlertTriangle,
  Percent,
  ArrowUpRight,
} from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface DashboardData {
  summary: {
    totalInvoiced: string;
    totalCollected: string;
    pendingBalance: string;
    overdueAmount: string;
    totalTaxes: string;
  };
  statusCounts: Record<string, number>;
  aging: {
    current: string;
    days1_30: string;
    days31_60: string;
    days61_90: string;
    days90Plus: string;
  };
  topClients: Array<{ clientId: number; name: string; total: number; count: number }>;
  recentInvoices: Array<{
    id: number;
    number: string;
    type: string;
    status: string;
    clientName: string;
    total: string;
    currency: string;
    issueDate: string;
  }>;
}

export function DashboardClient() {
  const { t } = useAppPreferences();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 dark:bg-slate-800 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: t.dashboard.totalInvoiced,
      value: `$${Number(data.summary.totalInvoiced).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      icon: TrendingUp,
      accent: 'text-[#0f2342] dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50',
    },
    {
      label: t.dashboard.totalCollected,
      value: `$${Number(data.summary.totalCollected).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      icon: Wallet,
      accent: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      label: t.dashboard.pendingBalance,
      value: `$${Number(data.summary.pendingBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      icon: Clock,
      accent: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
    },
    {
      label: t.dashboard.overdueAmount,
      value: `$${Number(data.summary.overdueAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      icon: AlertTriangle,
      accent: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50',
    },
    {
      label: t.dashboard.totalTaxes,
      value: `$${Number(data.summary.totalTaxes).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      icon: Percent,
      accent: 'text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
    },
  ];

  const agingBuckets = [
    { label: t.dashboard.agingCurrent, amount: data.aging.current, color: 'bg-emerald-500' },
    { label: t.dashboard.aging1_30, amount: data.aging.days1_30, color: 'bg-amber-500' },
    { label: t.dashboard.aging31_60, amount: data.aging.days31_60, color: 'bg-orange-500' },
    { label: t.dashboard.aging61_90, amount: data.aging.days61_90, color: 'bg-rose-500' },
    { label: t.dashboard.aging90Plus, amount: data.aging.days90Plus, color: 'bg-rose-700' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white tracking-tight">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.dashboard.subtitle}</p>
        </div>
        <Link
          href="/invoices/new"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f2342] hover:bg-[#173564] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm transition-colors self-start"
        >
          <span>{t.invoices.newBtn}</span>
          <ArrowUpRight className="w-4 h-4" />
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <div className={`p-2 rounded-lg ${kpi.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {kpi.value}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Aging */}
        <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#0f2342] dark:text-white mb-4">
            {t.dashboard.agingTitle}
          </h2>
          <div className="space-y-3">
            {agingBuckets.map((b) => (
              <div key={b.label} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${b.color}`} />
                  <span className="text-slate-600 dark:text-slate-300">{b.label}</span>
                </div>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  ${Number(b.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Status breakdown */}
        <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#0f2342] dark:text-white mb-4">
            {t.dashboard.statusBreakdown}
          </h2>
          <div className="space-y-2.5">
            {Object.entries(data.statusCounts).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between">
                <StatusBadge status={status} />
                <span className="font-mono text-sm font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Clients */}
        <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-[#0f2342] dark:text-white mb-4">
            {t.dashboard.topClients}
          </h2>
          <div className="space-y-3">
            {data.topClients.map((c) => (
              <div key={c.clientId} className="flex items-center justify-between text-sm">
                <div className="truncate pr-3">
                  <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{c.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{c.count} docs</div>
                </div>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                  ${c.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Documents */}
      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0f2342] dark:text-white">{t.dashboard.recentDocs}</h2>
          <Link href="/invoices" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">
            {t.invoices.view} →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">{t.invoices.number}</th>
                <th className="px-5 py-3">{t.invoices.client}</th>
                <th className="px-5 py-3">{t.invoices.issueDate}</th>
                <th className="px-5 py-3">{t.invoices.status}</th>
                <th className="px-5 py-3 text-right">{t.invoices.total}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3 font-mono font-semibold text-[#0f2342] dark:text-sky-300">
                    <Link href={`/invoices/${inv.id}`} className="hover:underline">
                      {inv.number}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-slate-700 dark:text-slate-200">{inv.clientName}</td>
                  <td className="px-5 py-3 text-slate-500 dark:text-slate-400 tabular-nums">
                    {new Date(inv.issueDate).toISOString().slice(0, 10)}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {inv.currency} {Number(inv.total).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
