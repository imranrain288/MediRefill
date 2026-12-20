'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Plus,
  Download,
  Upload,
  AlertOctagon,
  Package,
  ArrowLeftRight,
  Building2,
  MapPin,
  Pencil,
} from 'lucide-react';
import { NEPAL_DISTRICTS } from '@/lib/nepal-districts';
import { DateDisplay } from '@/components/ui/DateDisplay';

interface PharmacyProfileDTO {
  id: string;
  name: string;
  ddaLicenseNumber: string;
  address: string;
  district: string;
  phone: string;
  digestEmail: string;
  openingHours: string;
  latitude: number;
  longitude: number;
  stockFinderOptIn: boolean;
  showPricesInFinder: boolean;
  showExactQuantitiesInFinder: boolean;
  dailyDigestEnabled: boolean;
  lastInventoryUpdatedAt: string;
}

interface InventoryItemDTO {
  id: string;
  medicineName: string;
  genericName: string;
  strength: string;
  form: string;
  batchNumber: string;
  quantity: number;
  lowStockThreshold: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  manufactureDate: string;
  expiryDate: string;
  supplier: string;
  daysToExpiry: number;
  expiryBucket: 'expired' | 'expiring_30' | 'expiring_60' | 'expiring_90' | 'safe';
  isLowStock: boolean;
  isOutOfStock: boolean;
}

interface FefoItemDTO {
  id: string;
  medicineName: string;
  genericName: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
  daysToExpiry: number;
  expiryBucket: string;
  isLowStock: boolean;
  fefoPriorityRank: number;
  fefoAction: string;
}

interface FefoResponse {
  counts: {
    expired: number;
    expiring30: number;
    expiring60: number;
    expiring90: number;
    lowStock: number;
    outOfStock: number;
  };
  fefoQueue: FefoItemDTO[];
  sellFirstRecommendations: FefoItemDTO[];
}

interface MovementDTO {
  id: string;
  medicineName: string;
  batchNumber: string;
  type: 'sold' | 'purchased' | 'adjusted' | 'expired_discarded';
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  unitPrice: number | null;
  reason: string;
  occurredAt: string;
}

type TabKey = 'inventory' | 'fefo' | 'movements' | 'csv' | 'profile';

export function PharmacyDashboardClient() {
  const t = useTranslations('pharmacy');
  const [tab, setTab] = useState<TabKey>('inventory');
  const [profile, setProfile] = useState<PharmacyProfileDTO | null>(null);
  const [inventory, setInventory] = useState<InventoryItemDTO[]>([]);
  const [fefo, setFefo] = useState<FefoResponse | null>(null);
  const [movements, setMovements] = useState<MovementDTO[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Profile form state (defaults centered on Kathmandu)
  const [profileForm, setProfileForm] = useState({
    name: '',
    ddaLicenseNumber: '',
    address: '',
    district: 'Kathmandu',
    phone: '',
    digestEmail: '',
    openingHours: 'Sun-Fri 7:00 AM - 9:00 PM',
    latitude: '27.7172',
    longitude: '85.3240',
    stockFinderOptIn: false,
    showPricesInFinder: false,
    showExactQuantitiesInFinder: false,
    dailyDigestEnabled: true,
  });

  // Add / Edit batch modal
  const batchDialogRef = useRef<HTMLDialogElement>(null);
  const batchTitleId = useId();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [batchForm, setBatchForm] = useState({
    medicineName: '',
    genericName: '',
    strength: '',
    form: 'tablet',
    batchNumber: '',
    quantity: '100',
    lowStockThreshold: '20',
    purchasePrice: '10',
    sellingPrice: '14',
    mrp: '15',
    manufactureDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
    supplier: '',
  });

  // Stock movement modal
  const movementDialogRef = useRef<HTMLDialogElement>(null);
  const movementTitleId = useId();
  const [moveTarget, setMoveTarget] = useState<InventoryItemDTO | null>(null);
  const [moveForm, setMoveForm] = useState({
    type: 'sold' as 'sold' | 'purchased' | 'adjusted' | 'expired_discarded',
    quantity: '10',
    direction: 'decrease' as 'increase' | 'decrease',
    reason: '',
  });

  // CSV Import state
  const [csvResult, setCsvResult] = useState<{
    createdCount: number;
    updatedCount: number;
    errorCount: number;
    errors: Array<{ rowNumber: number; message: string }>;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const profRes = await fetch('/api/pharmacy/profile');
    if (profRes.ok) {
      const { pharmacy } = await profRes.json();
      setProfile(pharmacy);
      if (pharmacy) {
        setProfileForm({
          name: pharmacy.name,
          ddaLicenseNumber: pharmacy.ddaLicenseNumber,
          address: pharmacy.address,
          district: pharmacy.district,
          phone: pharmacy.phone,
          digestEmail: pharmacy.digestEmail,
          openingHours: pharmacy.openingHours,
          latitude: String(pharmacy.latitude),
          longitude: String(pharmacy.longitude),
          stockFinderOptIn: pharmacy.stockFinderOptIn,
          showPricesInFinder: pharmacy.showPricesInFinder,
          showExactQuantitiesInFinder: pharmacy.showExactQuantitiesInFinder,
          dailyDigestEnabled: pharmacy.dailyDigestEnabled,
        });

        const [invRes, fefoRes, movRes] = await Promise.all([
          fetch(`/api/pharmacy/inventory?q=${encodeURIComponent(search)}`),
          fetch('/api/pharmacy/expiry-fefo'),
          fetch('/api/pharmacy/movements'),
        ]);
        if (invRes.ok) setInventory((await invRes.json()).items);
        if (fefoRes.ok) setFefo(await fefoRes.json());
        if (movRes.ok) setMovements((await movRes.json()).movements);
      } else {
        setTab('profile');
      }
    }
    setLoading(false);
  }, [search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const res = await fetch('/api/pharmacy/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...profileForm,
        latitude: Number(profileForm.latitude),
        longitude: Number(profileForm.longitude),
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error || 'Could not save pharmacy profile.');
      return;
    }

    setStatusMessage('Pharmacy profile saved.');
    await loadAll();
    setTab('inventory');
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const payload = {
      ...batchForm,
      quantity: Number(batchForm.quantity),
      lowStockThreshold: Number(batchForm.lowStockThreshold),
      purchasePrice: Number(batchForm.purchasePrice),
      sellingPrice: Number(batchForm.sellingPrice),
      mrp: Number(batchForm.mrp),
    };

    const url = editingId ? `/api/pharmacy/inventory/${editingId}` : '/api/pharmacy/inventory';
    const method = editingId ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json();
      setErrorMessage(err.error || 'Could not save batch.');
      return;
    }

    batchDialogRef.current?.close();
    setEditingId(null);
    await loadAll();
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    setErrorMessage('');

    const res = await fetch('/api/pharmacy/movements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inventoryItemId: moveTarget.id,
        type: moveForm.type,
        quantity: Number(moveForm.quantity),
        direction: moveForm.direction,
        reason: moveForm.reason || undefined,
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      setErrorMessage(err.error || 'Could not record stock movement.');
      return;
    }

    movementDialogRef.current?.close();
    setMoveTarget(null);
    setMoveForm({ type: 'sold', quantity: '10', direction: 'decrease', reason: '' });
    await loadAll();
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    setCsvResult(null);

    const fd = new FormData();
    fd.append('file', file);

    const res = await fetch('/api/pharmacy/inventory/csv', {
      method: 'POST',
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error || 'CSV import failed.');
      return;
    }
    setCsvResult(json);
    await loadAll();
  };

  const openEditBatch = (item: InventoryItemDTO) => {
    setEditingId(item.id);
    setBatchForm({
      medicineName: item.medicineName,
      genericName: item.genericName,
      strength: item.strength,
      form: item.form,
      batchNumber: item.batchNumber,
      quantity: String(item.quantity),
      lowStockThreshold: String(item.lowStockThreshold),
      purchasePrice: String(item.purchasePrice),
      sellingPrice: String(item.sellingPrice),
      mrp: String(item.mrp),
      manufactureDate: item.manufactureDate.slice(0, 10),
      expiryDate: item.expiryDate.slice(0, 10),
      supplier: item.supplier,
    });
    setErrorMessage('');
    batchDialogRef.current?.showModal();
  };

  const expiryBadge = (bucket: string, days: number) => {
    if (bucket === 'expired') {
      return (
        <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
          EXPIRED ({Math.abs(days)}d ago)
        </span>
      );
    }
    if (bucket === 'expiring_30') {
      return (
        <span className="inline-flex rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">
          ≤30d ({days}d)
        </span>
      );
    }
    if (bucket === 'expiring_60') {
      return (
        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          ≤60d ({days}d)
        </span>
      );
    }
    if (bucket === 'expiring_90') {
      return (
        <span className="inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">
          ≤90d ({days}d)
        </span>
      );
    }
    return (
      <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        Safe ({days}d)
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('title')}</h1>
          {profile && (
            <p className="text-xs text-slate-600 mt-0.5">
              {profile.name} · {profile.address}, {profile.district} · Last updated:{' '}
              <DateDisplay value={profile.lastInventoryUpdatedAt} />
            </p>
          )}
        </div>
        {profile && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setErrorMessage('');
              batchDialogRef.current?.showModal();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('addBatch')}</span>
          </button>
        )}
      </div>

      {/* Alert KPI Summary */}
      {fefo && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl border border-red-200 bg-white p-3.5">
            <p className="text-xs text-slate-500">{t('expired')}</p>
            <p className="text-2xl font-bold text-red-700 mt-0.5">{fefo.counts.expired}</p>
          </div>
          <div className="rounded-xl border border-orange-200 bg-white p-3.5">
            <p className="text-xs text-slate-500">{t('expiring30')}</p>
            <p className="text-2xl font-bold text-orange-700 mt-0.5">{fefo.counts.expiring30}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white p-3.5">
            <p className="text-xs text-slate-500">{t('expiring60')}</p>
            <p className="text-2xl font-bold text-amber-700 mt-0.5">{fefo.counts.expiring60}</p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-white p-3.5">
            <p className="text-xs text-slate-500">{t('expiring90')}</p>
            <p className="text-2xl font-bold text-sky-700 mt-0.5">{fefo.counts.expiring90}</p>
          </div>
          <div className="rounded-xl border border-purple-200 bg-white p-3.5">
            <p className="text-xs text-slate-500">{t('lowStock')}</p>
            <p className="text-2xl font-bold text-purple-700 mt-0.5">{fefo.counts.lowStock}</p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2" role="tablist">
        {(
          [
            ['inventory', t('tabInventory'), Package],
            ['fefo', t('tabFefo'), AlertOctagon],
            ['movements', t('tabMovements'), ArrowLeftRight],
            ['csv', t('tabCsv'), Upload],
            ['profile', t('tabProfile'), Building2],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            disabled={!profile && key !== 'profile'}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              tab === key
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 disabled:opacity-40'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {loading && <p className="text-sm text-slate-500">Loading pharmacy data...</p>}

      {/* TAB 1: INVENTORY */}
      {!loading && tab === 'inventory' && profile && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              placeholder="Search brand, generic, batch, or supplier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-80 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <span className="text-xs text-slate-500">{inventory.length} batch(es)</span>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="inventory-table-caption"
            className="table-wrapper"
          >
            <table>
              <caption id="inventory-table-caption" className="sr-only">
                Pharmacy inventory batches sorted by expiry date
              </caption>
              <thead>
                <tr>
                  <th className="p-3 font-semibold text-slate-700">Medicine</th>
                  <th className="p-3 font-semibold text-slate-700">Batch</th>
                  <th className="p-3 font-semibold text-slate-700">Stock</th>
                  <th className="p-3 font-semibold text-slate-700">Prices (NPR)</th>
                  <th className="p-3 font-semibold text-slate-700">Expiry</th>
                  <th className="p-3 font-semibold text-slate-700">Supplier</th>
                  <th className="p-3 font-semibold text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <th className="p-3 font-semibold text-slate-900">
                      <div>{item.medicineName}</div>
                      <div className="text-xs font-normal text-slate-500">
                        {item.genericName} {item.strength}
                      </div>
                    </th>
                    <td className="p-3 font-mono text-xs" data-label="Batch">{item.batchNumber}</td>
                    <td className="p-3" data-label="Stock">
                      <span className="font-semibold">{item.quantity}</span>
                      <span className="text-xs text-slate-500"> / min {item.lowStockThreshold}</span>
                      {item.isOutOfStock && (
                        <span className="ml-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">
                          OUT
                        </span>
                      )}
                      {item.isLowStock && (
                        <span className="ml-1.5 rounded bg-purple-100 px-1.5 py-0.5 text-[11px] font-semibold text-purple-700">
                          LOW
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-xs" data-label="Prices">
                      <div>MRP: {item.mrp}</div>
                      <div className="text-slate-500">
                        Buy: {item.purchasePrice} · Sell: {item.sellingPrice}
                      </div>
                    </td>
                    <td className="p-3" data-label="Expiry">
                      <div className="text-xs">
                        <DateDisplay value={item.expiryDate} />
                      </div>
                      <div className="mt-1">{expiryBadge(item.expiryBucket, item.daysToExpiry)}</div>
                    </td>
                    <td className="p-3 text-xs text-slate-700" data-label="Supplier">{item.supplier}</td>
                    <td className="p-3" data-label="Actions">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMoveTarget(item);
                            setErrorMessage('');
                            movementDialogRef.current?.showModal();
                          }}
                          className="rounded border border-brand-300 bg-brand-50 px-2 py-1 text-xs font-medium text-brand-800 hover:bg-brand-100"
                        >
                          Stock +/-
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBatch(item)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: EXPIRY & FEFO BOARD */}
      {!loading && tab === 'fefo' && fefo && (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
            <strong>FEFO (First-Expired, First-Out):</strong> Batches below are ordered strictly by
            nearest expiry date. Quarantine and discard expired batches immediately — never dispense
            expired medicine. Prioritize Rank #1, #2, #3 batches at the counter.
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="fefo-table-caption"
            className="table-wrapper"
          >
            <table>
              <caption id="fefo-table-caption" className="sr-only">
                FEFO expiry priority queue
              </caption>
              <thead>
                <tr>
                  <th className="p-3 font-semibold text-slate-700">FEFO Priority</th>
                  <th className="p-3 font-semibold text-slate-700">Medicine &amp; Batch</th>
                  <th className="p-3 font-semibold text-slate-700">Qty</th>
                  <th className="p-3 font-semibold text-slate-700">Expiry Date</th>
                  <th className="p-3 font-semibold text-slate-700">Recommended Action</th>
                </tr>
              </thead>
              <tbody>
                {fefo.fefoQueue.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <th className="p-3 font-bold text-slate-900">
                      {item.fefoPriorityRank > 0 ? `#${item.fefoPriorityRank}` : '—'}
                    </th>
                    <td className="p-3" data-label="Medicine">
                      <div className="font-semibold text-slate-900">{item.medicineName}</div>
                      <div className="text-xs text-slate-500">
                        {item.genericName} · Batch {item.batchNumber}
                      </div>
                    </td>
                    <td className="p-3 font-medium" data-label="Qty">{item.quantity}</td>
                    <td className="p-3" data-label="Expiry">
                      <DateDisplay value={item.expiryDate} showBoth />
                      <div className="mt-1">{expiryBadge(item.expiryBucket, item.daysToExpiry)}</div>
                    </td>
                    <td className="p-3 text-xs font-semibold" data-label="Action">
                      {item.fefoAction === 'discard_do_not_sell' && (
                        <span className="text-red-700">QUARANTINE &amp; DISCARD (DO NOT SELL)</span>
                      )}
                      {item.fefoAction === 'sell_first_urgent' && (
                        <span className="text-orange-700">SELL FIRST — URGENT (&le;30 days)</span>
                      )}
                      {item.fefoAction === 'sell_priority' && (
                        <span className="text-amber-700">Sell ahead of newer batches</span>
                      )}
                      {item.fefoAction === 'restock' && <span className="text-slate-500">Out of stock — reorder</span>}
                      {item.fefoAction === 'normal' && <span className="text-emerald-700">Normal rotation</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STOCK MOVEMENTS */}
      {!loading && tab === 'movements' && (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="movements-table-caption"
          className="table-wrapper"
        >
          <table>
            <caption id="movements-table-caption" className="sr-only">
              Pharmacy stock movement audit log
            </caption>
            <thead>
              <tr>
                <th className="p-3 font-semibold text-slate-700">Medicine</th>
                <th className="p-3 font-semibold text-slate-700">Type</th>
                <th className="p-3 font-semibold text-slate-700">Change</th>
                <th className="p-3 font-semibold text-slate-700">Before → After</th>
                <th className="p-3 font-semibold text-slate-700">Reason</th>
                <th className="p-3 font-semibold text-slate-700">Date</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-t border-slate-100">
                  <th className="p-3 font-medium text-slate-900">
                    {m.medicineName} <span className="text-xs text-slate-500">({m.batchNumber})</span>
                  </th>
                  <td className="p-3 capitalize text-xs font-semibold" data-label="Type">
                    {m.type.replace('_', ' ')}
                  </td>
                  <td
                    className={`p-3 font-semibold ${
                      m.quantityDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                    data-label="Change"
                  >
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="p-3 text-xs" data-label="Before -> After">
                    {m.quantityBefore} → {m.quantityAfter}
                  </td>
                  <td className="p-3 text-xs text-slate-600" data-label="Reason">{m.reason || '—'}</td>
                  <td className="p-3 text-xs" data-label="Date">
                    <DateDisplay value={m.occurredAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: CSV IMPORT / EXPORT */}
      {!loading && tab === 'csv' && profile && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Export Inventory CSV</h2>
            <p className="text-xs text-slate-600">
              Download all batches (including prices, supplier, and ISO expiry dates) for accounting
              or backup.
            </p>
            <a
              href="/api/pharmacy/inventory/csv"
              download
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download CSV</span>
            </a>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Import Inventory CSV</h2>
            <p className="text-xs text-slate-600">
              Columns: <code>medicineName, genericName, strength, form, batchNumber, quantity, lowStockThreshold, purchasePrice, sellingPrice, mrp, manufactureDate, expiryDate, supplier</code>
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-700"
            />
            {csvResult && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <p className="font-semibold text-emerald-700">
                  Imported: {csvResult.createdCount} new, {csvResult.updatedCount} updated,{' '}
                  {csvResult.errorCount} row error(s).
                </p>
                {csvResult.errors.map((err, i) => (
                  <p key={i} className="text-red-700">
                    Row {err.rowNumber}: {err.message}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PHARMACY PROFILE */}
      {!loading && tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-sm"
        >
          {!profile && (
            <p className="rounded-lg bg-brand-50 border border-brand-200 p-3 text-xs text-brand-900">
              {t('setupPrompt')}
            </p>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ph-name" className="block text-xs font-medium text-slate-700">Pharmacy name *</label>
              <input
                id="ph-name"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="ph-dda" className="block text-xs font-medium text-slate-700">
                DDA Registration No. (optional)
              </label>
              <input
                id="ph-dda"
                value={profileForm.ddaLicenseNumber}
                onChange={(e) => setProfileForm({ ...profileForm, ddaLicenseNumber: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ph-address" className="block text-xs font-medium text-slate-700">Street address *</label>
              <input
                id="ph-address"
                required
                placeholder="e.g. Maharajgunj Chowk, Ward 3"
                value={profileForm.address}
                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="ph-district" className="block text-xs font-medium text-slate-700">District *</label>
              <select
                id="ph-district"
                value={profileForm.district}
                onChange={(e) => setProfileForm({ ...profileForm, district: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {NEPAL_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ph-phone" className="block text-xs font-medium text-slate-700">Phone *</label>
              <input
                id="ph-phone"
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="ph-email" className="block text-xs font-medium text-slate-700">Daily Digest Email *</label>
              <input
                id="ph-email"
                type="email"
                required
                value={profileForm.digestEmail}
                onChange={(e) => setProfileForm({ ...profileForm, digestEmail: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="ph-hours" className="block text-xs font-medium text-slate-700">Opening hours *</label>
              <input
                id="ph-hours"
                required
                value={profileForm.openingHours}
                onChange={(e) => setProfileForm({ ...profileForm, openingHours: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="ph-lat" className="block text-xs font-medium text-slate-700">Latitude *</label>
              <input
                id="ph-lat"
                type="number"
                step="0.000001"
                required
                value={profileForm.latitude}
                onChange={(e) => setProfileForm({ ...profileForm, latitude: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="ph-lng" className="block text-xs font-medium text-slate-700">Longitude *</label>
              <input
                id="ph-lng"
                type="number"
                step="0.000001"
                required
                value={profileForm.longitude}
                onChange={(e) => setProfileForm({ ...profileForm, longitude: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.geolocation?.getCurrentPosition((pos) => {
                  setProfileForm((prev) => ({
                    ...prev,
                    latitude: pos.coords.latitude.toFixed(6),
                    longitude: pos.coords.longitude.toFixed(6),
                  }));
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Use GPS</span>
            </button>
          </div>

          <div className="space-y-2 rounded-lg bg-slate-50 p-4 border border-slate-200 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={profileForm.dailyDigestEnabled}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, dailyDigestEnabled: e.target.checked })
                }
              />
              <span>Send daily expiry &amp; low-stock email digest</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={profileForm.stockFinderOptIn}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, stockFinderOptIn: e.target.checked })
                }
              />
              <span>Opt-in to Phase 2 Public Stock Finder (shows in-stock / low / out status only)</span>
            </label>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Save pharmacy profile
          </button>
        </form>
      )}

      {/* Add / Edit Batch Dialog */}
      <dialog
        ref={batchDialogRef}
        aria-labelledby={batchTitleId}
        {...({ closedby: 'closerequest' } as Record<string, string>)}
        className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id={batchTitleId} className="text-lg font-bold text-slate-900">
          {editingId ? 'Edit Inventory Batch' : t('addBatch')}
        </h1>
        <form onSubmit={handleSaveBatch} className="mt-4 space-y-3 text-sm">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="b-name" className="block text-xs font-medium text-slate-700">Medicine / Brand Name *</label>
              <input
                id="b-name"
                required
                value={batchForm.medicineName}
                onChange={(e) => setBatchForm({ ...batchForm, medicineName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-generic" className="block text-xs font-medium text-slate-700">Generic Name *</label>
              <input
                id="b-generic"
                required
                value={batchForm.genericName}
                onChange={(e) => setBatchForm({ ...batchForm, genericName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="b-strength" className="block text-xs font-medium text-slate-700">Strength</label>
              <input
                id="b-strength"
                placeholder="500 mg"
                value={batchForm.strength}
                onChange={(e) => setBatchForm({ ...batchForm, strength: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-batch" className="block text-xs font-medium text-slate-700">Batch Number *</label>
              <input
                id="b-batch"
                required
                value={batchForm.batchNumber}
                onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 uppercase"
              />
            </div>
            <div>
              <label htmlFor="b-supplier" className="block text-xs font-medium text-slate-700">Supplier *</label>
              <input
                id="b-supplier"
                required
                value={batchForm.supplier}
                onChange={(e) => setBatchForm({ ...batchForm, supplier: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label htmlFor="b-qty" className="block text-xs font-medium text-slate-700">Qty *</label>
              <input
                id="b-qty"
                type="number"
                min="0"
                required
                value={batchForm.quantity}
                onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-low" className="block text-xs font-medium text-slate-700">Low Alert *</label>
              <input
                id="b-low"
                type="number"
                min="0"
                required
                value={batchForm.lowStockThreshold}
                onChange={(e) => setBatchForm({ ...batchForm, lowStockThreshold: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-buy" className="block text-xs font-medium text-slate-700">Buy NPR *</label>
              <input
                id="b-buy"
                type="number"
                step="0.01"
                min="0"
                required
                value={batchForm.purchasePrice}
                onChange={(e) => setBatchForm({ ...batchForm, purchasePrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-sell" className="block text-xs font-medium text-slate-700">Sell NPR *</label>
              <input
                id="b-sell"
                type="number"
                step="0.01"
                min="0"
                required
                value={batchForm.sellingPrice}
                onChange={(e) => setBatchForm({ ...batchForm, sellingPrice: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-mrp" className="block text-xs font-medium text-slate-700">MRP NPR *</label>
              <input
                id="b-mrp"
                type="number"
                step="0.01"
                min="0"
                required
                value={batchForm.mrp}
                onChange={(e) => setBatchForm({ ...batchForm, mrp: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="b-mfg" className="block text-xs font-medium text-slate-700">Manufacture Date *</label>
              <input
                id="b-mfg"
                type="date"
                required
                value={batchForm.manufactureDate}
                onChange={(e) => setBatchForm({ ...batchForm, manufactureDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="b-exp" className="block text-xs font-medium text-slate-700">Expiry Date *</label>
              <input
                id="b-exp"
                type="date"
                required
                value={batchForm.expiryDate}
                onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => batchDialogRef.current?.close()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Save batch
            </button>
          </div>
        </form>
      </dialog>

      {/* Stock Movement Dialog */}
      <dialog
        ref={movementDialogRef}
        aria-labelledby={movementTitleId}
        {...({ closedby: 'closerequest' } as Record<string, string>)}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id={movementTitleId} className="text-lg font-bold text-slate-900">
          {t('recordMovement')}
        </h1>
        {moveTarget && (
          <p className="text-xs text-slate-600 mt-1">
            {moveTarget.medicineName} (Batch {moveTarget.batchNumber}) · Current stock: {moveTarget.quantity}
          </p>
        )}
        <form onSubmit={handleRecordMovement} className="mt-4 space-y-3 text-sm">
          <div>
            <label htmlFor="mv-type" className="block text-xs font-medium text-slate-700">Movement type</label>
            <select
              id="mv-type"
              value={moveForm.type}
              onChange={(e) =>
                setMoveForm({
                  ...moveForm,
                  type: e.target.value as typeof moveForm.type,
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="sold">Sold (dispensed)</option>
              <option value="purchased">Purchased (restock)</option>
              <option value="adjusted">Manual adjustment</option>
              <option value="expired_discarded">Expired / Discarded</option>
            </select>
          </div>
          {moveForm.type === 'adjusted' && (
            <div>
              <label htmlFor="mv-dir" className="block text-xs font-medium text-slate-700">Adjustment direction</label>
              <select
                id="mv-dir"
                value={moveForm.direction}
                onChange={(e) =>
                  setMoveForm({ ...moveForm, direction: e.target.value as 'increase' | 'decrease' })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="decrease">Decrease stock (-)</option>
                <option value="increase">Increase stock (+)</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="mv-qty" className="block text-xs font-medium text-slate-700">Quantity</label>
            <input
              id="mv-qty"
              type="number"
              min="1"
              required
              value={moveForm.quantity}
              onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="mv-reason" className="block text-xs font-medium text-slate-700">Reason / Bill Ref</label>
            <input
              id="mv-reason"
              placeholder="Optional note or invoice #"
              value={moveForm.reason}
              onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => movementDialogRef.current?.close()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Record movement
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
