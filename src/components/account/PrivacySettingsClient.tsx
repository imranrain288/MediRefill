'use client';

import React, { useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { Download, Trash2, ShieldCheck, Check } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { useDisplayPreferences } from '@/components/layout/AppProviders';

interface AccountSettings {
  email: string;
  fullName: string;
  role: string;
  preferredLocale: 'en' | 'ne';
  preferredCalendar: 'AD' | 'BS';
  notificationChannels: Array<'email' | 'sms' | 'viber' | 'whatsapp'>;
  consent: {
    accepted: boolean;
    acceptedAt?: string;
    version: string;
  };
}

export function PrivacySettingsClient() {
  const t = useTranslations('account');
  const { locale, setCalendar } = useDisplayPreferences();

  const [settings, setSettings] = useState<AccountSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    fetch('/api/account/consent')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSettings(data);
        setLoading(false);
      });
  }, []);

  const toggleChannel = (ch: 'email' | 'sms' | 'viber' | 'whatsapp') => {
    if (!settings) return;
    const exists = settings.notificationChannels.includes(ch);
    const next = exists
      ? settings.notificationChannels.filter((c) => c !== ch)
      : [...settings.notificationChannels, ch];
    if (next.length === 0) return;
    setSettings({ ...settings, notificationChannels: next });
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setMessage('');
    const res = await fetch('/api/account/consent', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accepted: settings.consent.accepted,
        preferredCalendar: settings.preferredCalendar,
        notificationChannels: settings.notificationChannels,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setCalendar(settings.preferredCalendar);
      setMessage('Privacy & notification preferences saved.');
    }
  };

  const handlePermanentDelete = async () => {
    setDeleteError('');
    const res = await fetch('/api/account/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmPhrase }),
    });
    if (!res.ok) {
      const data = await res.json();
      setDeleteError(data.error || 'Could not delete account.');
      return;
    }
    await signOut({ callbackUrl: `/${locale}` });
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Loading privacy settings...</p>;
  }

  if (!settings) {
    return <p className="text-sm text-red-600">Please sign in to manage your account data.</p>;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600 mt-1">
          Signed in as <span className="font-medium text-slate-900">{settings.email}</span> ({settings.role})
        </p>
      </div>

      {/* Consent & Notification Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-brand-700 font-semibold">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          <h2>Health Data Consent &amp; Preferences</h2>
        </div>

        <p className="text-sm text-slate-600">
          Consent version <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{settings.consent.version}</code>
          {settings.consent.acceptedAt && (
            <>
              {' · '}Accepted on <DateDisplay value={settings.consent.acceptedAt} showBoth />
            </>
          )}
        </p>

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-800">Default Calendar Display</p>
          <div className="flex gap-3">
            {(['AD', 'BS'] as const).map((cal) => (
              <button
                key={cal}
                type="button"
                onClick={() => setSettings({ ...settings, preferredCalendar: cal })}
                className={`rounded-lg border px-4 py-2 text-sm font-medium ${
                  settings.preferredCalendar === cal
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-300 text-slate-700'
                }`}
              >
                {cal === 'AD' ? 'Gregorian (AD)' : 'Bikram Sambat (वि.सं. BS)'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-800">Reminder Notification Channels</p>
          <p className="text-xs text-slate-500">
            Email is live in Phase 1. SMS (Sparrow/Aakash), Viber, and WhatsApp channels are ready for Phase 2 activation.
          </p>
          <div className="flex flex-wrap gap-2">
            {(['email', 'sms', 'viber', 'whatsapp'] as const).map((ch) => {
              const active = settings.notificationChannels.includes(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => toggleChannel(ch)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium capitalize ${
                    active
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {ch}
                  {ch !== 'email' && <span className="opacity-75">(Phase 2)</span>}
                </button>
              );
            })}
          </div>
        </div>

        {message && <p className="text-sm text-emerald-700 font-medium">{message}</p>}

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save preferences'}
        </button>
      </section>

      {/* Export My Data */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{t('exportTitle')}</h2>
        <p className="text-sm text-slate-600">{t('exportDesc')}</p>
        <a
          href="/api/account/export"
          download
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{t('exportBtn')}</span>
        </a>
      </section>

      {/* Delete My Account & Data */}
      <section className="rounded-xl border border-red-200 bg-red-50/40 p-6 space-y-3">
        <h2 className="text-lg font-semibold text-red-800">{t('deleteTitle')}</h2>
        <p className="text-sm text-red-900/80">{t('deleteDesc')}</p>
        <div>
          <label htmlFor="delete-phrase" className="block text-xs font-medium text-red-900 mb-1">
            Type <strong>DELETE MY ACCOUNT</strong> below to enable permanent deletion:
          </label>
          <input
            id="delete-phrase"
            type="text"
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
            placeholder="DELETE MY ACCOUNT"
            className="w-full max-w-sm rounded-lg border border-red-300 bg-white px-3 py-2 text-sm"
          />
        </div>
        {deleteError && <p className="text-sm text-red-700">{deleteError}</p>}
        <button
          type="button"
          disabled={confirmPhrase !== 'DELETE MY ACCOUNT'}
          onClick={() => setShowDeleteDialog(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>{t('deleteBtn')}</span>
        </button>
      </section>

      <ConfirmDialog
        open={showDeleteDialog}
        title="Permanently delete your account and all data?"
        description="This immediately erases your user account, all family profiles, encrypted medicine schedules, refill logs, and reminders. This action cannot be undone."
        confirmLabel="Yes, delete everything"
        cancelLabel="Keep my account"
        destructive
        onConfirm={handlePermanentDelete}
        onClose={() => setShowDeleteDialog(false)}
      />
    </div>
  );
}
