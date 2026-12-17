'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Receipt, Lock, Mail, ArrowRight } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { ThemeLangControls } from '@/components/layout/ThemeLangControls';

const DEMO_USERS = [
  { email: 'admin@facturapro.demo', role: 'Admin' },
  { email: 'facturador@facturapro.demo', role: 'Billing' },
  { email: 'contador@facturapro.demo', role: 'Accountant' },
  { email: 'cliente@facturapro.demo', role: 'Client' },
];

export default function LoginPage() {
  const router = useRouter();
  const { t } = useAppPreferences();
  const [email, setEmail] = useState('admin@facturapro.demo');
  const [password, setPassword] = useState('DemoPass123!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError(t.auth.invalidCredentials);
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (data.user?.role === 'client') {
        router.push('/invoices');
      } else {
        router.push('/');
      }
      router.refresh();
    } catch {
      setError(t.auth.invalidCredentials);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6">
      <div className="flex justify-between items-center max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0f2342] dark:bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <Receipt className="w-5 h-5" />
          </div>
          <span className="font-bold text-lg text-[#0f2342] dark:text-white">{t.brand}</span>
        </div>
        <ThemeLangControls />
      </div>

      <div className="w-full max-w-md mx-auto my-8">
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white">{t.auth.title}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.auth.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                {t.auth.email}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                {t.auth.password}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0f2342] hover:bg-[#173564] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? t.auth.signingIn : t.auth.submit}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {t.auth.demoAccounts}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_USERS.map((u) => (
                <button
                  key={u.email}
                  type="button"
                  onClick={() => {
                    setEmail(u.email);
                    setPassword('DemoPass123!');
                  }}
                  className="text-left px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] transition-colors cursor-pointer"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{u.role}</div>
                  <div className="text-slate-500 dark:text-slate-400 truncate">{u.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <footer className="text-center text-xs text-slate-500 dark:text-slate-400">
        {t.brand} · {t.tagline}
      </footer>
    </div>
  );
}
