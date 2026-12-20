'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { Pill, LogOut, ShieldCheck, Globe, Calendar } from 'lucide-react';
import { useDisplayPreferences } from './AppProviders';

export function Navbar() {
  const t = useTranslations('nav');
  const appT = useTranslations('app');
  const pathname = usePathname();
  const { data: session } = useSession();
  const { locale, calendar, setCalendar } = useDisplayPreferences();

  const otherLocale = locale === 'en' ? 'ne' : 'en';
  const switchedLocalePath = pathname
    ? pathname.replace(/^\/(en|ne)(?=\/|$)/, `/${otherLocale}`)
    : `/${otherLocale}`;

  const role = session?.user?.role;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <Link
            href={`/${locale}`}
            className="flex items-center gap-2 font-bold text-lg text-brand-700"
          >
            <Pill className="h-5 w-5" aria-hidden="true" />
            <span>MediRefill</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-4 text-sm font-medium">
            {(!session || role === 'patient' || role === 'admin') && (
              <Link
                href={`/${locale}/patient`}
                className={`px-2.5 py-1.5 rounded-md ${
                  pathname?.includes('/patient')
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('patient')}
              </Link>
            )}
            {(!session || role === 'pharmacy_owner' || role === 'pharmacy_staff' || role === 'admin') && (
              <Link
                href={`/${locale}/pharmacy`}
                className={`px-2.5 py-1.5 rounded-md ${
                  pathname?.includes('/pharmacy')
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('pharmacy')}
              </Link>
            )}
            {session && (
              <Link
                href={`/${locale}/account`}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 ${
                  pathname?.includes('/account')
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {t('account')}
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {/* Calendar AD / BS toggle */}
          <button
            type="button"
            onClick={() => setCalendar(calendar === 'AD' ? 'BS' : 'AD')}
            title="Switch between Gregorian (AD) and Bikram Sambat (BS)"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{calendar === 'AD' ? appT('calendarAD') : appT('calendarBS')}</span>
          </button>

          {/* Language EN / नेपाली toggle */}
          <Link
            href={switchedLocalePath}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === 'en' ? 'नेपाली' : 'English'}</span>
          </Link>

          {session ? (
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: `/${locale}` })}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('logout')}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href={`/${locale}/auth/login`}
                className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {t('login')}
              </Link>
              <Link
                href={`/${locale}/auth/register`}
                className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
              >
                {t('register')}
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
