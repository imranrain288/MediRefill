'use client';

import { formatNepalDate } from '@/lib/timezone';
import { useDisplayPreferences } from '@/components/layout/AppProviders';

/**
 * Displays a UTC-stored Gregorian date in Asia/Kathmandu time using either
 * Gregorian (AD) or Bikram Sambat (BS) according to the user's toggle.
 */
export function DateDisplay({
  value,
  showBoth = false,
}: {
  value: string | Date | null | undefined;
  showBoth?: boolean;
}) {
  const { locale, calendar } = useDisplayPreferences();

  if (!value) return <span>—</span>;

  const primary = formatNepalDate(value, { locale, calendar });
  if (!showBoth) {
    return <time dateTime={new Date(value).toISOString()}>{primary}</time>;
  }

  const secondaryCalendar = calendar === 'BS' ? 'AD' : 'BS';
  const secondary = formatNepalDate(value, { locale, calendar: secondaryCalendar });

  return (
    <time dateTime={new Date(value).toISOString()}>
      {primary} <span className="text-slate-500 text-xs">({secondary})</span>
    </time>
  );
}
