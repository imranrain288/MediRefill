'use client';

import React, { createContext, useContext, useState } from 'react';
import { SessionProvider } from 'next-auth/react';
import type { AppLocale } from '@/i18n/routing';

export type CalendarPreference = 'AD' | 'BS';

interface DisplayPreferencesContextValue {
  locale: AppLocale;
  calendar: CalendarPreference;
  setCalendar: (cal: CalendarPreference) => void;
}

const DisplayPreferencesContext = createContext<DisplayPreferencesContextValue>({
  locale: 'en',
  calendar: 'AD',
  setCalendar: () => {},
});

export function useDisplayPreferences() {
  return useContext(DisplayPreferencesContext);
}

export function AppProviders({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: AppLocale;
}) {
  const [calendar, setCalendar] = useState<CalendarPreference>(locale === 'ne' ? 'BS' : 'AD');

  return (
    <SessionProvider>
      <DisplayPreferencesContext.Provider value={{ locale, calendar, setCalendar }}>
        {children}
      </DisplayPreferencesContext.Provider>
    </SessionProvider>
  );
}
