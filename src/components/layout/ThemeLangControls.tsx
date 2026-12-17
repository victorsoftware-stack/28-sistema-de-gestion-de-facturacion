'use client';

import React from 'react';
import { Moon, Sun, Languages } from 'lucide-react';
import { useAppPreferences } from '@/components/providers/AppPreferencesProvider';

export function ThemeLangControls() {
  const { locale, setLocale, theme, toggleTheme, t } = useAppPreferences();

  return (
    <div className="flex items-center gap-2">
      <div
        className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs font-medium shadow-xs"
        role="group"
        aria-label={t.nav.language}
      >
        <Languages className="w-3.5 h-3.5 mx-1.5 text-slate-500 dark:text-slate-400" />
        <button
          type="button"
          onClick={() => setLocale('es')}
          data-testid="lang-es"
          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
            locale === 'es'
              ? 'bg-[#0f2342] text-white dark:bg-emerald-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          ES
        </button>
        <button
          type="button"
          onClick={() => setLocale('en')}
          data-testid="lang-en"
          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
            locale === 'en'
              ? 'bg-[#0f2342] text-white dark:bg-emerald-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          EN
        </button>
      </div>

      <button
        type="button"
        onClick={toggleTheme}
        data-testid="theme-toggle"
        title={theme === 'light' ? t.nav.darkMode : t.nav.lightMode}
        aria-label={theme === 'light' ? t.nav.darkMode : t.nav.lightMode}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs transition-colors cursor-pointer"
      >
        {theme === 'light' ? (
          <>
            <Moon className="w-3.5 h-3.5 text-[#0f2342]" />
            <span className="hidden sm:inline">{t.nav.darkMode}</span>
          </>
        ) : (
          <>
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{t.nav.lightMode}</span>
          </>
        )}
      </button>
    </div>
  );
}
