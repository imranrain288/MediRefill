'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, RefreshCw, Users, AlertTriangle, Clock, Bell, Trash2 } from 'lucide-react';
import { DateDisplay } from '@/components/ui/DateDisplay';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface FamilyMemberDTO {
  id: string;
  name: string;
  relation: string;
  dateOfBirth: string;
  notes: string;
}

interface PatientMedicineDTO {
  id: string;
  familyMemberId: string | null;
  familyMember?: FamilyMemberDTO | null;
  brandName: string;
  genericName: string;
  strength: string;
  unit: string;
  dosageSchedule: string;
  dailyDose: number;
  quantityPerPack: number;
  dateStarted: string;
  quantityOnHand: number;
  nextRefillDate: string;
  reminderLeadDays: number[];
  reminderChannels: Array<'email' | 'sms' | 'viber' | 'whatsapp'>;
  dailyDoseReminderEnabled: boolean;
  dailyDoseReminderTimes: string[];
  notes: string;
  computed: {
    estimatedQuantityLeft: number;
    daysRemaining: number;
    isOverdue: boolean;
    runsOutAt: string;
    status: 'ok' | 'upcoming' | 'low' | 'out';
  };
}

interface RefillHistoryItem {
  id: string;
  medicineLabel: string;
  refilledAt: string;
  quantityAdded: number;
  newQuantityOnHand: number;
}

interface DashboardResponse {
  summary: {
    totalActive: number;
    runningLowCount: number;
    upcomingRefillsCount: number;
    familyProfilesCount: number;
  };
  familyMembers: FamilyMemberDTO[];
  medicines: PatientMedicineDTO[];
  runningLow: PatientMedicineDTO[];
  upcomingRefills: PatientMedicineDTO[];
  recentRefills: RefillHistoryItem[];
}

export function PatientDashboardClient() {
  const t = useTranslations('patient');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>('all');

  // Native <dialog> refs
  const addMedDialogRef = useRef<HTMLDialogElement>(null);
  const addFamilyDialogRef = useRef<HTMLDialogElement>(null);
  const refillDialogRef = useRef<HTMLDialogElement>(null);

  const addMedTitleId = useId();
  const addFamilyTitleId = useId();
  const refillTitleId = useId();

  const [refillTarget, setRefillTarget] = useState<PatientMedicineDTO | null>(null);
  const [refillQty, setRefillQty] = useState('30');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Add Medicine form state
  const [medForm, setMedForm] = useState({
    familyMemberId: '',
    brandName: '',
    genericName: '',
    strength: '',
    unit: 'tablets',
    dosageSchedule: '1 tablet once daily after meal',
    dailyDose: '1',
    quantityPerPack: '30',
    dateStarted: new Date().toISOString().slice(0, 10),
    quantityOnHand: '30',
    leadDaysText: '7, 2',
    dailyDoseReminderEnabled: false,
    dailyDoseTime: '08:00',
    notes: '',
  });

  // Add Family Member form state
  const [familyForm, setFamilyForm] = useState({
    name: '',
    relation: 'parent',
    dateOfBirth: '',
    notes: '',
  });

  const [formError, setFormError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/patient/dashboard');
    if (res.ok) {
      const json: DashboardResponse = await res.json();
      setData(json);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const leadDays = medForm.leadDaysText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 60);

    const res = await fetch('/api/patient/medicines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        familyMemberId: medForm.familyMemberId || null,
        brandName: medForm.brandName,
        genericName: medForm.genericName,
        strength: medForm.strength,
        unit: medForm.unit,
        dosageSchedule: medForm.dosageSchedule,
        dailyDose: Number(medForm.dailyDose),
        quantityPerPack: Number(medForm.quantityPerPack),
        dateStarted: medForm.dateStarted,
        quantityOnHand: Number(medForm.quantityOnHand),
        reminderLeadDays: leadDays.length ? leadDays : [7, 2],
        reminderChannels: ['email'],
        dailyDoseReminderEnabled: medForm.dailyDoseReminderEnabled,
        dailyDoseReminderTimes: [medForm.dailyDoseTime],
        notes: medForm.notes,
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      setFormError(err.error || 'Could not save medicine.');
      return;
    }

    addMedDialogRef.current?.close();
    setMedForm((prev) => ({ ...prev, brandName: '', genericName: '', strength: '', notes: '' }));
    await loadDashboard();
  };

  const handleAddFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = await fetch('/api/patient/family', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(familyForm),
    });

    if (!res.ok) {
      const err = await res.json();
      setFormError(err.error || 'Could not add family member.');
      return;
    }

    addFamilyDialogRef.current?.close();
    setFamilyForm({ name: '', relation: 'parent', dateOfBirth: '', notes: '' });
    await loadDashboard();
  };

  const handleMarkRefilled = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refillTarget) return;
    setFormError('');

    const res = await fetch(`/api/patient/medicines/${refillTarget.id}/refill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantityAdded: Number(refillQty) }),
    });

    if (!res.ok) {
      const err = await res.json();
      setFormError(err.error || 'Could not update refill.');
      return;
    }

    refillDialogRef.current?.close();
    setRefillTarget(null);
    await loadDashboard();
  };

  const handleDeleteMedicine = async () => {
    if (!deleteTargetId) return;
    await fetch(`/api/patient/medicines/${deleteTargetId}`, { method: 'DELETE' });
    setDeleteTargetId(null);
    await loadDashboard();
  };

  const visibleMedicines =
    data?.medicines.filter((m) =>
      selectedFamilyId === 'all' ? true : m.familyMemberId === selectedFamilyId
    ) ?? [];

  const statusBadge = (med: PatientMedicineDTO) => {
    const { status, daysRemaining } = med.computed;
    if (status === 'out') {
      return (
        <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
          {t('overdue')}
        </span>
      );
    }
    if (status === 'low') {
      return (
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          {t('runsOutIn', { days: daysRemaining })}
        </span>
      );
    }
    if (status === 'upcoming') {
      return (
        <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
          {t('runsOutIn', { days: daysRemaining })}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
        {t('runsOutIn', { days: daysRemaining })}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('title')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Encrypted at rest Â· Never shared with pharmacies Â· Asia/Kathmandu calendar
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setFormError('');
              addFamilyDialogRef.current?.showModal();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{t('addFamily')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              addMedDialogRef.current?.showModal();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('addMedicine')}</span>
          </button>
        </div>
      </div>


      {/* Summary KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-red-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
            {t('runningLow')}
          </p>
          <p className="mt-1 text-2xl font-bold text-red-700">{data?.summary.runningLowCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-sky-600" aria-hidden="true" />
            {t('upcomingRefills')}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-700">{data?.summary.upcomingRefillsCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{t('activeMedicines')}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{data?.summary.totalActive ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{t('familyProfiles')}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{data?.summary.familyProfilesCount ?? 0}</p>
        </div>
      </div>

      {/* Family filter pills */}
      {data && data.familyMembers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by family member">
          <button
            type="button"
            onClick={() => setSelectedFamilyId('all')}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              selectedFamilyId === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            {t('allMembers')}
          </button>
          {data.familyMembers.map((fm) => (
            <button
              key={fm.id}
              type="button"
              onClick={() => setSelectedFamilyId(fm.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                selectedFamilyId === fm.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              {fm.name} ({fm.relation})
            </button>
          ))}
        </div>
      )}

      {/* Medicines list */}
      {loading ? (
        <p className="text-sm text-slate-500">Loading medicines...</p>
      ) : visibleMedicines.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          {t('noMedicines')}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {visibleMedicines.map((med) => (
            <article
              key={med.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">
                      {med.brandName}{' '}
                      <span className="font-normal text-slate-600">{med.strength}</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Generic: {med.genericName}
                      {med.familyMember ? ` Â· For: ${med.familyMember.name} (${med.familyMember.relation})` : ''}
                    </p>
                  </div>
                  {statusBadge(med)}
                </div>

                <div className="text-xs text-slate-700 space-y-1 bg-slate-50 rounded-lg p-3">
                  <p>
                    <strong>Schedule (as prescribed):</strong> {med.dosageSchedule} ({med.dailyDose}{' '}
                    {med.unit}/day)
                  </p>
                  <p>
                    <strong>Estimated left:</strong> {med.computed.estimatedQuantityLeft} {med.unit} Â·{' '}
                    <strong>Refill by:</strong> <DateDisplay value={med.computed.runsOutAt} showBoth />
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-600">
                    <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Reminders: {med.reminderLeadDays.join(', ')} days before
                      {med.dailyDoseReminderEnabled
                        ? ` Â· Daily reminder ON (${med.dailyDoseReminderTimes.join(', ')})`
                        : ' Â· Daily reminder OFF'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setRefillTarget(med);
                    setRefillQty(String(med.quantityPerPack));
                    refillDialogRef.current?.showModal();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('markRefilled')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTargetId(med.id)}
                  aria-label={`Remove ${med.brandName}`}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-500 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Refill History */}
      {data && data.recentRefills.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">{t('refillHistory')}</h2>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Refill history">
            <table>
              <thead>
                <tr>
                  <th className="p-3 font-semibold text-slate-700">Medicine</th>
                  <th className="p-3 font-semibold text-slate-700">Date Refilled</th>
                  <th className="p-3 font-semibold text-slate-700">Quantity Added</th>
                  <th className="p-3 font-semibold text-slate-700">New Total</th>
                </tr>
              </thead>
              <tbody>
                {data.recentRefills.map((rf) => (
                  <tr key={rf.id} className="border-t border-slate-100">
                    <th className="p-3 font-medium text-slate-900">{rf.medicineLabel}</th>
                    <td className="p-3" data-label="Date Refilled">
                      <DateDisplay value={rf.refilledAt} showBoth />
                    </td>
                    <td className="p-3" data-label="Quantity Added">+{rf.quantityAdded}</td>
                    <td className="p-3" data-label="New Total">{rf.newQuantityOnHand}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Medicine Native Modal Dialog */}
      <dialog
        ref={addMedDialogRef}
        aria-labelledby={addMedTitleId}
        {...({ closedby: 'closerequest' } as Record<string, string>)}
        className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id={addMedTitleId} className="text-lg font-bold text-slate-900">
          {t('addMedicine')}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Enter the schedule exactly as instructed by your doctor or pharmacist.
        </p>

        {formError && <p className="mt-3 text-sm text-red-700">{formError}</p>}

        <form onSubmit={handleAddMedicine} className="mt-4 space-y-3 text-sm">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="med-brand" className="block text-xs font-medium text-slate-700">Brand name *</label>
              <input
                id="med-brand"
                required
                placeholder="e.g. Amlod-5"
                value={medForm.brandName}
                onChange={(e) => setMedForm({ ...medForm, brandName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="med-generic" className="block text-xs font-medium text-slate-700">Generic name *</label>
              <input
                id="med-generic"
                required
                placeholder="e.g. Amlodipine"
                value={medForm.genericName}
                onChange={(e) => setMedForm({ ...medForm, genericName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="med-strength" className="block text-xs font-medium text-slate-700">Strength *</label>
              <input
                id="med-strength"
                required
                placeholder="5 mg"
                value={medForm.strength}
                onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="med-unit" className="block text-xs font-medium text-slate-700">Unit</label>
              <input
                id="med-unit"
                value={medForm.unit}
                onChange={(e) => setMedForm({ ...medForm, unit: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="med-family" className="block text-xs font-medium text-slate-700">Family member</label>
              <select
                id="med-family"
                value={medForm.familyMemberId}
                onChange={(e) => setMedForm({ ...medForm, familyMemberId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="">Myself</option>
                {data?.familyMembers.map((fm) => (
                  <option key={fm.id} value={fm.id}>
                    {fm.name} ({fm.relation})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="med-schedule" className="block text-xs font-medium text-slate-700">
              Dosage schedule (your doctor&apos;s instruction) *
            </label>
            <input
              id="med-schedule"
              required
              value={medForm.dosageSchedule}
              onChange={(e) => setMedForm({ ...medForm, dosageSchedule: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="med-daily" className="block text-xs font-medium text-slate-700">Daily qty *</label>
              <input
                id="med-daily"
                type="number"
                step="0.25"
                min="0.1"
                required
                value={medForm.dailyDose}
                onChange={(e) => setMedForm({ ...medForm, dailyDose: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="med-pack" className="block text-xs font-medium text-slate-700">Qty / pack *</label>
              <input
                id="med-pack"
                type="number"
                min="1"
                required
                value={medForm.quantityPerPack}
                onChange={(e) => setMedForm({ ...medForm, quantityPerPack: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="med-onhand" className="block text-xs font-medium text-slate-700">Qty on hand *</label>
              <input
                id="med-onhand"
                type="number"
                min="0"
                step="0.5"
                required
                value={medForm.quantityOnHand}
                onChange={(e) => setMedForm({ ...medForm, quantityOnHand: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="med-start" className="block text-xs font-medium text-slate-700">Date started *</label>
              <input
                id="med-start"
                type="date"
                required
                value={medForm.dateStarted}
                onChange={(e) => setMedForm({ ...medForm, dateStarted: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="med-leads" className="block text-xs font-medium text-slate-700">
                Reminder lead days (comma-separated)
              </label>
              <input
                id="med-leads"
                value={medForm.leadDaysText}
                onChange={(e) => setMedForm({ ...medForm, leadDaysText: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={medForm.dailyDoseReminderEnabled}
                  onChange={(e) =>
                    setMedForm({ ...medForm, dailyDoseReminderEnabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <span>Enable optional daily dose reminder (off by default)</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              onClick={() => addMedDialogRef.current?.close()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Save medicine
            </button>
          </div>
        </form>
      </dialog>

      {/* Add Family Member Dialog */}
      <dialog
        ref={addFamilyDialogRef}
        aria-labelledby={addFamilyTitleId}
        {...({ closedby: 'closerequest' } as Record<string, string>)}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id={addFamilyTitleId} className="text-lg font-bold text-slate-900">
          {t('addFamily')}
        </h1>
        <form onSubmit={handleAddFamily} className="mt-4 space-y-3 text-sm">
          <div>
            <label htmlFor="fm-name" className="block text-xs font-medium text-slate-700">Name *</label>
            <input
              id="fm-name"
              required
              placeholder="e.g. Aama (Sita Sharma)"
              value={familyForm.name}
              onChange={(e) => setFamilyForm({ ...familyForm, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div>
            <label htmlFor="fm-relation" className="block text-xs font-medium text-slate-700">Relation *</label>
            <select
              id="fm-relation"
              value={familyForm.relation}
              onChange={(e) => setFamilyForm({ ...familyForm, relation: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              <option value="parent">Parent</option>
              <option value="child">Child</option>
              <option value="spouse">Spouse</option>
              <option value="grandparent">Grandparent</option>
              <option value="self">Self</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="fm-dob" className="block text-xs font-medium text-slate-700">
              Date of Birth (optional, encrypted)
            </label>
            <input
              id="fm-dob"
              type="date"
              value={familyForm.dateOfBirth}
              onChange={(e) => setFamilyForm({ ...familyForm, dateOfBirth: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => addFamilyDialogRef.current?.close()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Add profile
            </button>
          </div>
        </form>
      </dialog>

      {/* Mark as Refilled Dialog */}
      <dialog
        ref={refillDialogRef}
        aria-labelledby={refillTitleId}
        {...({ closedby: 'closerequest' } as Record<string, string>)}
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id={refillTitleId} className="text-lg font-bold text-slate-900">
          {t('markRefilled')}
        </h1>
        {refillTarget && (
          <p className="mt-1 text-xs text-slate-600">
            {refillTarget.brandName} ({refillTarget.strength}) â€” estimated {refillTarget.computed.estimatedQuantityLeft}{' '}
            {refillTarget.unit} remaining.
          </p>
        )}
        <form onSubmit={handleMarkRefilled} className="mt-4 space-y-3 text-sm">
          <div>
            <label htmlFor="refill-qty" className="block text-xs font-medium text-slate-700">
              Quantity purchased / added ({refillTarget?.unit || 'units'})
            </label>
            <input
              id="refill-qty"
              type="number"
              min="0.5"
              step="0.5"
              required
              value={refillQty}
              onChange={(e) => setRefillQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => refillDialogRef.current?.close()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Confirm refill
            </button>
          </div>
        </form>
      </dialog>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Remove medicine from your list?"
        description="This stops future refill reminders for this medicine. Your past refill history remains available in your data export."
        confirmLabel="Remove medicine"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleDeleteMedicine}
        onClose={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
