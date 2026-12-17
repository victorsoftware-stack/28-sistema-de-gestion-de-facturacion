'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { dictionaries, type Dictionary, type Locale } from '@/lib/i18n/dictionaries';

export type Theme = 'light' | 'dark';

interface AppPreferencesContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  theme: Theme;
  toggleTheme: () => void;
  t: Dictionary;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

export function AppPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('es');
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const savedLocale = localStorage.getItem('facturapro_locale');
    const savedTheme = localStorage.getItem('facturapro_theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initialTheme: Theme =
      savedTheme === 'dark' || savedTheme === 'light'
        ? savedTheme
        : prefersDark
          ? 'dark'
          : 'light';

    document.documentElement.classList.toggle('dark', initialTheme === 'dark');

    queueMicrotask(() => {
      if (savedLocale === 'en' || savedLocale === 'es') {
        setLocaleState(savedLocale);
      }
      setTheme(initialTheme);
    });
  }, []);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    localStorage.setItem('facturapro_locale', l);
    document.documentElement.lang = l;
  };

  const toggleTheme = () => {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('facturapro_theme', next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  return (
    <AppPreferencesContext.Provider
      value={{
        locale,
        setLocale,
        theme,
        toggleTheme,
        t: dictionaries[locale],
      }}
    >
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences() {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error('useAppPreferences must be used within AppPreferencesProvider');
  }
  return ctx;
}
