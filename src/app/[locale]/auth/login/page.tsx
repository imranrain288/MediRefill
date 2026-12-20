'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { useDisplayPreferences } from '@/components/layout/AppProviders';

export default function LoginPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const { locale } = useDisplayPreferences();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const res = await signIn('credentials', {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (res?.error) {
      setError(res.error === 'CredentialsSignin' ? 'Invalid email or password.' : res.error);
      return;
    }

    // Fetch session to route patient vs pharmacy_owner to the right workspace
    const sessionRes = await fetch('/api/auth/session');
    const sessionData = await sessionRes.json();
    const role = sessionData?.user?.role;

    if (role === 'pharmacy_owner' || role === 'pharmacy_staff') {
      router.push(`/${locale}/pharmacy`);
    } else {
      router.push(`/${locale}/patient`);
    }
    router.refresh();
  };

  return (
    <div className="max-w-md mx-auto mt-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">{t('loginTitle')}</h1>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div className="mwg-field">
          <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
            {t('email')}
          </label>
          <span id="login-email-hint" className="block text-xs text-slate-500 mt-0.5 mb-1">
            {t('emailHint')}
          </span>
          <input
            id="login-email"
            name="email"
            type="email"
            required
            spellCheck={false}
            autoComplete="username"
            enterKeyHint="next"
            aria-describedby="login-email-hint"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
          <div className="error-msg">
            <span role="img" aria-label="Error">⚠️</span> {t('emailError')}
          </div>
        </div>

        <div className="mwg-field">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
              {t('password')}
            </label>
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPassword ? t('hidePassword') : t('showPassword')}</span>
            </button>
          </div>
          <input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            enterKeyHint="done"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {loading ? 'Signing in...' : t('signInButton')}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        {t('noAccount')}{' '}
        <Link href={`/${locale}/auth/register`} className="font-semibold text-brand-700 hover:underline">
          {t('createAccountButton')}
        </Link>
      </p>
    </div>
  );
}
