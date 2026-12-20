'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { useDisplayPreferences } from '@/components/layout/AppProviders';

export default function RegisterPage() {
  const t = useTranslations('auth');
  const router = useRouter();
  const { locale, calendar } = useDisplayPreferences();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'patient' | 'pharmacy_owner'>('patient');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        email,
        password,
        phone: phone || undefined,
        role,
        preferredLocale: locale,
        preferredCalendar: calendar,
        consentAccepted,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to create account.');
      setLoading(false);
      return;
    }

    const signInRes = await signIn('credentials', {
      email,
      password,
      redirect: false,
    });

    setLoading(false);
    if (signInRes?.error) {
      router.push(`/${locale}/auth/login`);
      return;
    }

    router.push(role === 'pharmacy_owner' ? `/${locale}/pharmacy` : `/${locale}/patient`);
    router.refresh();
  };

  return (
    <div className="max-w-lg mx-auto mt-4 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">{t('registerTitle')}</h1>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div className="mwg-field">
          <label htmlFor="full-name" className="block text-sm font-medium text-slate-700">
            {t('fullName')}
          </label>
          <input
            id="full-name"
            name="full-name"
            type="text"
            required
            minLength={2}
            autoComplete="name"
            enterKeyHint="next"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
          <div className="error-msg">
            <span role="img" aria-label="Error">⚠️</span> Please enter your full name.
          </div>
        </div>

        <div className="mwg-field">
          <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
            {t('email')}
          </label>
          <span id="reg-email-hint" className="block text-xs text-slate-500 mt-0.5 mb-1">
            {t('emailHint')}
          </span>
          <input
            id="reg-email"
            name="email"
            type="email"
            required
            spellCheck={false}
            autoComplete="username"
            enterKeyHint="next"
            aria-describedby="reg-email-hint"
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
            <label htmlFor="new-password" className="block text-sm font-medium text-slate-700">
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
          <ul id="password-rules" className="rules-list text-xs text-slate-500 mt-1 mb-1.5 list-disc pl-4">
            <li>At least 8 characters</li>
            <li>One uppercase letter, one lowercase letter, and one number</li>
          </ul>
          <input
            id="new-password"
            name="new-password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={8}
            pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,}"
            autoComplete="new-password"
            enterKeyHint="next"
            aria-describedby="password-rules"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
          <div className="error-msg">
            <span role="img" aria-label="Error">⚠️</span> {t('passwordError')}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="mwg-field">
            <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700">
              {t('phone')}
            </label>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+977-98XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="mwg-field">
            <label htmlFor="reg-role" className="block text-sm font-medium text-slate-700">
              {t('role')}
            </label>
            <select
              id="reg-role"
              name="role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'patient' | 'pharmacy_owner')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="patient">{t('rolePatient')}</option>
              <option value="pharmacy_owner">{t('rolePharmacy')}</option>
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <label className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              required
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            <span>{t('consentLabel')}</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {loading ? 'Creating account...' : t('createAccountButton')}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        {t('haveAccount')}{' '}
        <Link href={`/${locale}/auth/login`} className="font-semibold text-brand-700 hover:underline">
          {t('signInButton')}
        </Link>
      </p>
    </div>
  );
}
