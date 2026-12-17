'use client';

import React, { useEffect, useState } from 'react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';

interface AuditRow {
  id: number;
  action: string;
  entityType: string | null;
  entityId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  userName: string | null;
  userEmail: string | null;
}

export function AuditClient() {
  const { t } = useAppPreferences();
  const [logs, setLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    fetch('/api/audit')
      .then((r) => r.json())
      .then((d) => setLogs(d.logs ?? []));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white tracking-tight">
          {t.audit.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.audit.subtitle}</p>
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">{t.audit.date}</th>
                <th className="px-4 py-3">{t.audit.user}</th>
                <th className="px-4 py-3">{t.audit.action}</th>
                <th className="px-4 py-3">{t.audit.entity}</th>
                <th className="px-4 py-3">{t.audit.details}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                    {new Date(l.createdAt).toISOString().replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                    {l.userName ?? l.userEmail ?? 'System'}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {l.action}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {l.entityType} #{l.entityId}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500 max-w-xs truncate">
                    {l.details ? JSON.stringify(l.details) : '—'}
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
