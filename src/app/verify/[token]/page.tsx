'use client';

import React, { useEffect, useState, use } from 'react';
import { CheckCircle2, XCircle, Receipt } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { ThemeLangControls } from '@/components/layout/ThemeLangControls';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface VerifiedDoc {
  number: string;
  type: string;
  status: string;
  issueDate: string;
  currency: string;
  total: string;
  clientName: string;
  clientTaxId: string;
}

export default function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t } = useAppPreferences();
  const [doc, setDoc] = useState<VerifiedDoc | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetch(`/api/verify/${encodeURIComponent(token)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDoc(d.document))
      .catch(() => setNotFound(true));
  }, [token]);

  return (
    <div className="min-h-screen p-6 flex flex-col justify-between max-w-2xl mx-auto w-full">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2 font-bold text-[#0f2342] dark:text-white">
          <Receipt className="w-5 h-5 text-emerald-600" />
          <span>{t.brand}</span>
        </div>
        <ThemeLangControls />
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-lg my-8">
        <h1 className="text-xl font-bold text-[#0f2342] dark:text-white mb-4">{t.verify.title}</h1>
        {notFound ? (
          <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
            <XCircle className="w-6 h-6 shrink-0" />
            <p className="text-sm font-medium">{t.verify.notFound}</p>
          </div>
        ) : !doc ? (
          <div className="h-24 animate-pulse bg-slate-100 dark:bg-slate-800 rounded-xl" />
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              <span>{t.verify.valid}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <div className="text-xs text-slate-500">{t.invoices.number}</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">{doc.number}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.invoices.status}</div>
                <StatusBadge status={doc.status} />
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.invoices.client}</div>
                <div className="font-medium text-slate-900 dark:text-white">{doc.clientName}</div>
                <div className="text-xs text-slate-500">{doc.clientTaxId}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.invoices.total}</div>
                <div className="font-mono font-bold text-lg text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {doc.currency} {Number(doc.total).toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-xs text-slate-500">{t.brand}</div>
    </div>
  );
}
