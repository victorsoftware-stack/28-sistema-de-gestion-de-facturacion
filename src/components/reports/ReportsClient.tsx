'use client';

import React from 'react';
import { Download } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { DashboardClient } from '@/components/dashboard/DashboardClient';

export function ReportsClient() {
  const { t } = useAppPreferences();

  return (
    <div className="space-y-6">
      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0f2342] dark:text-white">{t.reports.title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.reports.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/reports/export?kind=invoices"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f2342] dark:bg-emerald-600 text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            <span>{t.reports.exportInvoices}</span>
          </a>
          <a
            href="/api/reports/export?kind=payments"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            <span>{t.reports.exportPayments}</span>
          </a>
        </div>
      </div>

      <DashboardClient />
    </div>
  );
}
