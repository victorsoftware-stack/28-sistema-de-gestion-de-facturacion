'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';
import { hasPermission, type SessionUser } from '@/lib/auth/rbac';

interface ClientRow {
  id: number;
  taxIdType: string;
  taxId: string;
  personType: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
}

export function ClientsClient({ user }: { user: SessionUser }) {
  const { t } = useAppPreferences();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    taxIdType: 'NIT',
    taxId: '',
    personType: 'legal',
    name: '',
    email: '',
    phone: '',
    addressLine1: '',
    city: '',
    country: 'Colombia',
  });
  const [error, setError] = useState('');

  const load = () =>
    fetch('/api/clients')
      .then((r) => r.json())
      .then((d) => setClients(d.clients ?? []));

  useEffect(() => {
    load();
  }, []);

  const canWrite = hasPermission(user.role, 'clients:write');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await fetch('/api/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowForm(false);
      setForm({
        taxIdType: 'NIT',
        taxId: '',
        personType: 'legal',
        name: '',
        email: '',
        phone: '',
        addressLine1: '',
        city: '',
        country: 'Colombia',
      });
      await load();
    } else {
      setError((await res.json()).error ?? 'Error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2342] dark:text-white tracking-tight">
            {t.clients.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.clients.subtitle}</p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f2342] dark:bg-emerald-600 text-white text-sm font-semibold cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            <span>{t.clients.newClient}</span>
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.taxIdType}</label>
            <select
              value={form.taxIdType}
              onChange={(e) => setForm({ ...form, taxIdType: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="NIT">NIT</option>
              <option value="RUT">RUT</option>
              <option value="VAT">VAT</option>
              <option value="DNI">DNI</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.taxId}</label>
            <input
              required
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.personType}</label>
            <select
              value={form.personType}
              onChange={(e) => setForm({ ...form, personType: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="legal">{t.clients.legal}</option>
              <option value="natural">{t.clients.natural}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.name}</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.email}</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.phone}</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.city}</label>
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">{t.clients.country}</label>
            <input
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>
          {error && <div className="sm:col-span-3 text-xs text-rose-600">{error}</div>}
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
            >
              {t.clients.save}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">{t.clients.name}</th>
                <th className="px-4 py-3">{t.clients.taxId}</th>
                <th className="px-4 py-3">{t.clients.email}</th>
                <th className="px-4 py-3">{t.clients.city}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {c.taxIdType}: {c.taxId}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{c.email ?? '—'}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {[c.city, c.country].filter(Boolean).join(', ') || '—'}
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
