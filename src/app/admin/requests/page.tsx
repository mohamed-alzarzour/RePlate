// Consolidated Admin Change Requests Inspector
// Shows full restaurant storefront context, owner contact, visual photo diffs, structured 7-day schedule diffs & dish cards
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Check,
  X,
  Loader2,
  MessageSquare,
  User,
  RefreshCw,
  UserCheck,
  Clock,
  ExternalLink,
  Phone,
  Mail,
  MapPin,
  Star,
  Store,
  UtensilsCrossed,
  Search,
  Eye,
  ArrowRight,
  ImageIcon,
  CalendarClock,
  ShoppingBag,
  Globe,
  ShieldAlert,
  UserMinus,
  RotateCcw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

type StatusTab = 'pending' | 'changes_requested' | 'approved' | 'rejected' | 'reverted' | 'all';

interface ModificationRequest {
  id: string;
  type: 'INFO_UPDATE' | 'MENU_UPDATE' | 'NEW_MENU_ITEM';
  data: Record<string, unknown> | null;
  originalData: Record<string, unknown> | null;
  status: string;
  createdAt: string;
  updatedAt?: string;
  adminNote?: string | null;
  assignedAdminId?: string | null;
  relatedMenuItemId?: string | null;
  revertedAt?: string | null;
  revertedByAdminId?: string | null;
  revertReason?: string | null;
  revertedByAdmin?: {
    id: string;
    name: string;
    email: string;
    employeeNumber: string | null;
  } | null;
  targetCity: string;
  assignedAdmin?: {
    id: string;
    name: string;
    email: string;
    employeeNumber: string | null;
  } | null;
  relatedMenuItem?: {
    id: string;
    name: string;
    price: number;
    category: string;
    imageUrl: string | null;
    approvalStatus: string;
    isAvailable: boolean;
    isVisible: boolean;
  } | null;
  restaurant: {
    id: string;
    name: string;
    slug?: string;
    description?: string | null;
    city: string;
    address?: string | null;
    buildingNo?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    imageUrl?: string | null;
    coverImage?: string | null;
    cuisineTypes?: string[];
    priceRange?: string | null;
    isApproved?: boolean;
    isActive?: boolean;
    rating?: number;
    reviewCount?: number;
    deliveryFee?: number;
    minimumOrderAmount?: number;
    estimatedPrepTime?: number;
    owner: {
      id?: string;
      name?: string;
      email: string;
      phone?: string | null;
    };
    _count?: {
      menuItems: number;
      orders: number;
    };
  };
}

interface StatusCounts {
  pending: number;
  changesRequested: number;
  approved: number;
  rejected: number;
  reverted: number;
}

const IMAGE_KEYS = new Set(['imageUrl', 'coverImage']);

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  description: 'Description',
  phone: 'Phone Number',
  email: 'Email',
  website: 'Website',
  address: 'Address & Location',
  operatingHours: 'Operating & Rescue Hours',
  price: 'Price (₺)',
  category: 'Category',
  imageUrl: 'Photo / Logo',
  coverImage: 'Cover Banner',
  ingredients: 'Ingredients',
  nutritionInfo: 'Nutrition Info',
  calories: 'Calories (kcal)',
  prepTime: 'Prep Time (min)',
  maxDailyQuantity: 'Max Daily Qty',
  allergens: 'Allergens',
  dietaryTags: 'Dietary Tags',
  itemOptions: 'Customization Options / Modifiers',
};

function labelForKey(key: string): string {
  return FIELD_LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}

function isPreviewableUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/');
}

interface NormalizedHour {
  day: string;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
  rescueStartTime: string;
  rescueEndTime: string;
}

const DAY_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

function normalizeHoursList(raw: unknown): Map<string, NormalizedHour> {
  const map = new Map<string, NormalizedHour>();
  if (!Array.isArray(raw)) return map;
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const h = item as Record<string, unknown>;
    const dayKey = String(h.dayOfWeek || h.day || '').trim().toUpperCase();
    if (!dayKey) continue;
    map.set(dayKey, {
      day: dayKey,
      openTime: String(h.openTime || '09:00'),
      closeTime: String(h.closeTime || '22:00'),
      isClosed: Boolean(h.isClosed),
      rescueStartTime: String(h.rescueStartTime || ''),
      rescueEndTime: String(h.rescueEndTime || ''),
    });
  }
  return map;
}

function OperatingHoursDiffTable({
  original,
  proposed,
}: {
  original: unknown;
  proposed: unknown;
}) {
  const origMap = normalizeHoursList(original);
  const propMap = normalizeHoursList(proposed);

  const days = DAY_ORDER.filter((d) => origMap.has(d) || propMap.has(d));
  if (days.length === 0) {
    return <p className="text-xs text-gray-500">No schedule details provided.</p>;
  }

  const formatSlot = (h?: NormalizedHour) => {
    if (!h) return '(not set)';
    if (h.isClosed) return 'Closed';
    const rescue =
      h.rescueStartTime && h.rescueEndTime ? ` · Rescue ${h.rescueStartTime}–${h.rescueEndTime}` : '';
    return `${h.openTime}–${h.closeTime}${rescue}`;
  };

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
      <div className="px-3.5 py-2 bg-gray-50 border-b border-gray-200 flex items-center gap-2 text-xs font-bold text-gray-700">
        <CalendarClock className="w-4 h-4 text-blue-600" />
        Operating &amp; Nightly Rescue Schedule Comparison
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-gray-50/60 text-gray-500 uppercase text-[11px] border-b border-gray-100">
            <tr>
              <th className="px-3 py-2 text-left">Day</th>
              <th className="px-3 py-2 text-left">Current Live Hours</th>
              <th className="px-3 py-2 text-left">Proposed Hours</th>
              <th className="px-3 py-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {days.map((day) => {
              const origStr = formatSlot(origMap.get(day));
              const propStr = formatSlot(propMap.get(day));
              const changed = origStr !== propStr;
              return (
                <tr key={day} className={changed ? 'bg-amber-50/60' : ''}>
                  <td className="px-3 py-2 font-semibold text-gray-800 capitalize">
                    {day.toLowerCase()}
                  </td>
                  <td className="px-3 py-2 font-mono text-gray-600">{origStr}</td>
                  <td
                    className={`px-3 py-2 font-mono ${
                      changed ? 'font-bold text-green-800' : 'text-gray-700'
                    }`}
                  >
                    {propStr}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {changed ? (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[10px] font-bold">
                        CHANGED
                      </span>
                    ) : (
                      <span className="text-[10px] text-gray-400">Unchanged</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ImageFieldDiff({
  fieldKey,
  original,
  proposed,
}: {
  fieldKey: string;
  original: unknown;
  proposed: unknown;
}) {
  const origUrl = isPreviewableUrl(original) ? original : null;
  const propUrl = isPreviewableUrl(proposed) ? proposed : null;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
      <div className="px-3.5 py-2 bg-gray-50 border-b border-gray-200 flex items-center gap-2 text-xs font-bold text-gray-700">
        <ImageIcon className="w-4 h-4 text-purple-600" />
        {labelForKey(fieldKey)} Visual Comparison
      </div>
      <div className="grid sm:grid-cols-2 gap-4 p-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase text-red-700">Current Image</p>
          {origUrl ? (
            <div className="relative w-full h-40 rounded-xl overflow-hidden border border-red-200 bg-gray-100">
              <Image src={origUrl} alt="Current" fill className="object-cover" unoptimized />
              <a
                href={origUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-2 right-2 px-2 py-1 bg-black/70 text-white text-[10px] rounded-md inline-flex items-center gap-1 hover:bg-black"
              >
                Full Size <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : (
            <div className="h-40 rounded-xl border border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
              No current image
            </div>
          )}
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase text-green-700">Proposed Image</p>
          {propUrl ? (
            <div className="relative w-full h-40 rounded-xl overflow-hidden border-2 border-green-300 bg-gray-100">
              <Image src={propUrl} alt="Proposed" fill className="object-cover" unoptimized />
              <a
                href={propUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-2 right-2 px-2 py-1 bg-black/70 text-white text-[10px] rounded-md inline-flex items-center gap-1 hover:bg-black"
              >
                Full Size <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : (
            <div className="h-40 rounded-xl border border-dashed border-red-200 bg-red-50/40 flex items-center justify-center text-xs text-red-500">
              Image will be removed
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function formatDiffValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '(empty)';
  if (key === 'price' && typeof val === 'number') return `₺${val.toFixed(2)}`;
  if (key === 'calories' && typeof val === 'number') return `${val} kcal`;
  if (key === 'prepTime' && typeof val === 'number') return `${val} min`;
  if (key === 'address' && typeof val === 'object' && !Array.isArray(val)) {
    const a = val as Record<string, unknown>;
    const lines = [
      a.street ? `Street: ${a.street}` : null,
      a.buildingNo ? `Building: ${a.buildingNo}` : null,
      a.floor ? `Floor: ${a.floor}` : null,
      a.suite ? `Suite: ${a.suite}` : null,
      a.city ? `City: ${a.city}` : null,
      a.state ? `State/District: ${a.state}` : null,
      a.zipCode ? `ZIP: ${a.zipCode}` : null,
      a.country ? `Country: ${a.country}` : null,
    ].filter(Boolean);
    return lines.join('\n') || '(empty)';
  }
  if (key === 'itemOptions' && Array.isArray(val)) {
    if (val.length === 0) return '(no modifiers)';
    return val
      .map((g) => {
        if (!g || typeof g !== 'object') return '';
        const grp = g as Record<string, unknown>;
        const choices = Array.isArray(grp.choices)
          ? grp.choices
              .map((c) => {
                const ch = c as Record<string, unknown>;
                return `${ch.name} (+₺${Number(ch.priceAdd ?? 0).toFixed(0)})`;
              })
              .join(', ')
          : '';
        return `${grp.name}${grp.isRequired ? ' [Required]' : ' [Optional]'}: ${choices}`;
      })
      .filter(Boolean)
      .join('\n');
  }
  if (Array.isArray(val)) return val.join(', ') || '(none)';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
}

function areValuesEqual(key: string, a: unknown, b: unknown): boolean {
  if (key === 'operatingHours') {
    const ma = normalizeHoursList(a);
    const mb = normalizeHoursList(b);
    if (ma.size !== mb.size) return false;
    for (const [day, ha] of ma.entries()) {
      const hb = mb.get(day);
      if (!hb) return false;
      if (
        ha.openTime !== hb.openTime ||
        ha.closeTime !== hb.closeTime ||
        ha.isClosed !== hb.isClosed ||
        ha.rescueStartTime !== hb.rescueStartTime ||
        ha.rescueEndTime !== hb.rescueEndTime
      ) {
        return false;
      }
    }
    return true;
  }
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function DiffInspector({
  original,
  proposed,
  type,
}: {
  original: Record<string, unknown> | null;
  proposed: Record<string, unknown> | null;
  type: ModificationRequest['type'];
}) {
  const [changedOnly, setChangedOnly] = useState(true);

  if (!proposed) return null;

  // New dish submission: rich card preview + structured specs
  if (type === 'NEW_MENU_ITEM' || !original) {
    const photoUrl = isPreviewableUrl(proposed.imageUrl) ? proposed.imageUrl : null;
    const price = typeof proposed.price === 'number' ? proposed.price : null;
    const otherEntries = Object.entries(proposed).filter(
      ([k]) => !['imageUrl', 'name', 'description', 'price', 'category'].includes(k)
    );

    return (
      <div className="space-y-4">
        <div className="bg-green-50/70 border border-green-200 rounded-xl p-4">
          <p className="text-[11px] font-bold uppercase text-green-800 mb-3">
            Proposed New Dish Preview
          </p>
          <div className="flex flex-col sm:flex-row gap-4 bg-white rounded-xl p-3.5 border border-green-100">
            <div className="relative w-full sm:w-40 h-32 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0">
              {photoUrl ? (
                <Image src={photoUrl} alt="New dish" fill className="object-cover" unoptimized />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-xs">
                  <UtensilsCrossed className="w-6 h-6 mb-1" />
                  No photo
                </div>
              )}
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-gray-900 text-base">
                  {String(proposed.name || 'Untitled Dish')}
                </h4>
                {price !== null && (
                  <span className="px-2.5 py-1 bg-green-100 text-green-800 rounded-lg font-bold text-sm">
                    ₺{price.toFixed(2)}
                  </span>
                )}
              </div>
              {typeof proposed.category === 'string' && (
                <span className="inline-block px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs font-medium">
                  {proposed.category}
                </span>
              )}
              <p className="text-xs text-gray-600 leading-relaxed">
                {String(proposed.description || 'No description provided.')}
              </p>
            </div>
          </div>

          {otherEntries.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-3">
              {otherEntries.map(([key, val]) => (
                <div key={key} className="bg-white p-2.5 rounded-lg border border-green-100">
                  <p className="text-[10px] font-bold uppercase text-gray-400">
                    {labelForKey(key)}
                  </p>
                  <p className="text-xs text-gray-800 whitespace-pre-wrap mt-0.5 font-mono">
                    {formatDiffValue(key, val)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const allKeys = Array.from(new Set([...Object.keys(original), ...Object.keys(proposed)]));
  const changedKeys = allKeys.filter((k) => !areValuesEqual(k, original[k], proposed[k]));
  const visibleKeys = changedOnly && changedKeys.length > 0 ? changedKeys : allKeys;

  const specialKeys = visibleKeys.filter((k) => k === 'operatingHours' || IMAGE_KEYS.has(k));
  const standardKeys = visibleKeys.filter((k) => k !== 'operatingHours' && !IMAGE_KEYS.has(k));

  // Optional price delta callout for MENU_UPDATE
  const origPrice = typeof original.price === 'number' ? original.price : null;
  const propPrice = typeof proposed.price === 'number' ? proposed.price : null;
  const priceDelta = origPrice !== null && propPrice !== null ? propPrice - origPrice : null;

  return (
    <div className="space-y-4">
      {/* Change Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-gray-800">
            {changedKeys.length} field{changedKeys.length === 1 ? '' : 's'} changed:
          </span>
          {changedKeys.length === 0 ? (
            <span className="text-gray-500">No field differences detected</span>
          ) : (
            changedKeys.map((k) => (
              <span
                key={k}
                className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded-full text-[11px] font-semibold"
              >
                {labelForKey(k)}
              </span>
            ))
          )}
          {priceDelta !== null && priceDelta !== 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                priceDelta > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
              }`}
            >
              Price {priceDelta > 0 ? '+' : ''}₺{priceDelta.toFixed(2)}
            </span>
          )}
        </div>

        {allKeys.length > changedKeys.length && (
          <button
            type="button"
            onClick={() => setChangedOnly((v) => !v)}
            className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
          >
            <Eye className="w-3.5 h-3.5" />
            {changedOnly
              ? `Show all ${allKeys.length} fields`
              : `Show changed only (${changedKeys.length})`}
          </button>
        )}
      </div>

      {/* Standard Field-by-Field Side-by-Side Table */}
      {standardKeys.length > 0 && (
        <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
          <div className="grid grid-cols-1 md:grid-cols-12 bg-gray-50 border-b border-gray-200 text-[11px] font-bold uppercase text-gray-500">
            <div className="md:col-span-3 px-3.5 py-2">Field</div>
            <div className="md:col-span-4 px-3.5 py-2 text-red-700">Current Live Value</div>
            <div className="md:col-span-5 px-3.5 py-2 text-green-700">Proposed Adjustment</div>
          </div>
          <div className="divide-y divide-gray-100">
            {standardKeys.map((key) => {
              const changed = !areValuesEqual(key, original[key], proposed[key]);
              return (
                <div
                  key={key}
                  className={`grid grid-cols-1 md:grid-cols-12 text-xs ${
                    changed ? 'bg-green-50/30' : ''
                  }`}
                >
                  <div className="md:col-span-3 px-3.5 py-3 font-semibold text-gray-800 flex items-start gap-1.5">
                    <span>{labelForKey(key)}</span>
                    {changed && (
                      <span className="px-1.5 py-0.5 bg-green-100 text-green-800 rounded text-[10px] font-bold">
                        EDIT
                      </span>
                    )}
                  </div>
                  <div className="md:col-span-4 px-3.5 py-3 bg-red-50/40 md:border-l border-gray-100 font-mono text-gray-700 whitespace-pre-wrap break-words">
                    {formatDiffValue(key, original[key])}
                  </div>
                  <div className="md:col-span-5 px-3.5 py-3 bg-green-50/50 md:border-l border-gray-100 font-mono text-gray-900 whitespace-pre-wrap break-words font-medium">
                    {formatDiffValue(key, proposed[key])}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rich Visual Image Diffs & Operating Hours Table */}
      {specialKeys.map((key) =>
        key === 'operatingHours' ? (
          <OperatingHoursDiffTable
            key={key}
            original={original[key]}
            proposed={proposed[key]}
          />
        ) : (
          <ImageFieldDiff
            key={key}
            fieldKey={key}
            original={original[key]}
            proposed={proposed[key]}
          />
        )
      )}
    </div>
  );
}

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState<ModificationRequest[]>([]);
  const [counts, setCounts] = useState<StatusCounts>({
    pending: 0,
    changesRequested: 0,
    approved: 0,
    rejected: 0,
    reverted: 0,
  });
  const [statusTab, setStatusTab] = useState<StatusTab>('pending');
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');
  const [isReadOnlyOversight, setIsReadOnlyOversight] = useState(false);
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
  const [directCities, setDirectCities] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeRequest, setActiveRequest] = useState<ModificationRequest | null>(null);
  const [actionType, setActionType] = useState<'REJECT' | 'REQUEST_CHANGES' | 'REVERT' | null>(null);
  const [note, setNote] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchRequests = useCallback(async (tab: StatusTab, scope: 'region' | 'direct') => {
    try {
      const res = await fetch(
        `/api/admin/modification-requests?status=${encodeURIComponent(tab)}&scope=${encodeURIComponent(scope)}`,
        {
          cache: 'no-store',
        }
      );
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
        if (json.counts) setCounts(json.counts);
        setIsReadOnlyOversight(Boolean(json.isReadOnlyOversight));
        if (json.adminTier) setAdminTier(json.adminTier);
        if (json.currentAdminId) setCurrentAdminId(json.currentAdminId);
        if (Array.isArray(json.directCities)) setDirectCities(json.directCities);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/admin/modification-requests?status=${encodeURIComponent(statusTab)}&scope=${encodeURIComponent(scopeMode)}`,
          { cache: 'no-store' }
        );
        if (res.ok && !cancelled) {
          const json = await res.json();
          setRequests(json.requests || []);
          if (json.counts) setCounts(json.counts);
          setIsReadOnlyOversight(Boolean(json.isReadOnlyOversight));
          if (json.adminTier) setAdminTier(json.adminTier);
          if (json.currentAdminId) setCurrentAdminId(json.currentAdminId);
          if (Array.isArray(json.directCities)) setDirectCities(json.directCities);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusTab, scopeMode]);

  const executeAction = async (
    id: string,
    action: 'CLAIM' | 'UNCLAIM' | 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES' | 'REVERT',
    noteVal?: string
  ) => {
    setProcessingId(id);
    try {
      const res = await fetch(`/api/admin/modification-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note: noteVal }),
      });

      const data = await res.json();
      if (res.ok) {
        setActiveRequest(null);
        setActionType(null);
        setNote('');
        await fetchRequests(statusTab, scopeMode);
      } else {
        alert(data.error || 'Action failed');
      }
    } catch {
      alert('Network error processing request');
    } finally {
      setProcessingId(null);
    }
  };

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(
      (r) =>
        r.restaurant.name.toLowerCase().includes(q) ||
        r.targetCity.toLowerCase().includes(q) ||
        r.restaurant.owner.email.toLowerCase().includes(q) ||
        (r.restaurant.owner.name || '').toLowerCase().includes(q) ||
        (r.relatedMenuItem?.name || '').toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q)
    );
  }, [requests, searchQuery]);

  const STATUS_TABS: Array<{ id: StatusTab; label: string; badge?: number }> = [
    { id: 'pending', label: 'Needs Review', badge: counts.pending + counts.changesRequested },
    { id: 'changes_requested', label: 'Changes Requested', badge: counts.changesRequested },
    { id: 'approved', label: 'Approved', badge: counts.approved },
    { id: 'reverted', label: 'Reverted', badge: counts.reverted },
    { id: 'rejected', label: 'Rejected', badge: counts.rejected },
    { id: 'all', label: 'All History' },
  ];

  const statusBadgeClass = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'REVERTED':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'REJECTED':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'CHANGES_REQUESTED':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Restaurant Page &amp; Menu Adjustment Queue
          </h2>
          <p className="text-sm text-gray-500">
            Inspect full storefront context, owner contact info, live page preview, and field-by-field adjustments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {adminTier === 'REGION' && directCities.length > 0 && (
            <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setScopeMode('region');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'region'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> All Region Cities
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setScopeMode('direct');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> My Direct Cities ({directCities.length})
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchRequests(statusTab, scopeMode);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {isReadOnlyOversight && (
        <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-900 flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-purple-600 shrink-0" />
          <span>
            <strong>Global Governance Read-Only Oversight:</strong> Routine partner approvals are
            processed by local City &amp; Regional Admins. You can inspect submissions and use{' '}
            <strong>Unclaim Stuck Request</strong> to release deadlocked claims back to the city queue.
          </span>
        </div>
      )}

      {/* Status Filter Bar + Search */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setLoading(true);
                setStatusTab(t.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                statusTab === t.id
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t.label}
              {typeof t.badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    statusTab === t.id ? 'bg-white text-red-600' : 'bg-white text-gray-700'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by restaurant, city, dish..."
            className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>
      </div>

      {/* Request Cards */}
      {loading ? (
        <div className="p-12 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-red-500" />
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 shadow-sm">
          <Check className="w-12 h-12 text-green-500 mx-auto mb-3" />
          <p className="text-gray-900 font-semibold">No adjustment requests here</p>
          <p className="text-gray-500 text-sm">
            Try switching filter tabs or refreshing when partners submit updates.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredRequests.map((req) => {
            const isActionable = req.status === 'PENDING' || req.status === 'CHANGES_REQUESTED';
            const rest = req.restaurant;
            const logoUrl = isPreviewableUrl(rest.imageUrl) ? rest.imageUrl : null;

            return (
              <div
                key={req.id}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
              >
                {/* Rich Restaurant Context Banner */}
                <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white space-y-4">
                  <div className="flex flex-wrap justify-between items-start gap-4">
                    <div className="flex gap-3.5 items-start">
                      <div className="relative w-14 h-14 rounded-xl bg-red-100 flex items-center justify-center text-red-700 font-bold text-lg overflow-hidden border border-gray-200 shrink-0">
                        {logoUrl ? (
                          <Image
                            src={logoUrl}
                            alt={rest.name}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          rest.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-lg text-gray-900">{rest.name}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClass(req.status)}`}
                          >
                            {req.status.replace(/_/g, ' ')}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                            {req.type.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-red-500" />
                            {[rest.address, rest.buildingNo, rest.city || req.targetCity]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                          {typeof rest.rating === 'number' && (
                            <span className="inline-flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                              {rest.rating.toFixed(1)} ({rest.reviewCount ?? 0})
                            </span>
                          )}
                          {rest._count && (
                            <>
                              <span className="inline-flex items-center gap-1">
                                <UtensilsCrossed className="w-3.5 h-3.5 text-gray-400" />
                                {rest._count.menuItems} dishes
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <ShoppingBag className="w-3.5 h-3.5 text-gray-400" />
                                {rest._count.orders} orders
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {rest.slug && (
                        <Link
                          href={`/restaurants/${rest.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Store className="w-3.5 h-3.5 text-green-600" />
                          View Live Storefront
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                      {req.assignedAdmin ? (
                        <span className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5" />
                          {req.assignedAdmin.name}
                          {req.assignedAdmin.employeeNumber && (
                            <span className="font-mono text-[10px] opacity-80">
                              ({req.assignedAdmin.employeeNumber})
                            </span>
                          )}
                        </span>
                      ) : (
                        req.assignedAdminId && (
                          <span className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5" /> Claimed
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  {/* Owner & Submission Metadata Strip */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-gray-200/70 text-xs">
                    <div className="bg-white rounded-lg px-3 py-2 border border-gray-100">
                      <p className="text-[10px] uppercase font-bold text-gray-400">Partner Owner</p>
                      <p className="font-semibold text-gray-800 flex items-center gap-1 mt-0.5 truncate">
                        <User className="w-3 h-3 text-gray-400 shrink-0" />
                        {rest.owner.name || 'Restaurant Partner'}
                      </p>
                    </div>
                    <div className="bg-white rounded-lg px-3 py-2 border border-gray-100">
                      <p className="text-[10px] uppercase font-bold text-gray-400">Owner Contact</p>
                      <p className="text-gray-700 flex items-center gap-1 mt-0.5 truncate">
                        <Mail className="w-3 h-3 text-gray-400 shrink-0" />
                        {rest.owner.email}
                      </p>
                      {(rest.owner.phone || rest.phone) && (
                        <p className="text-gray-600 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-gray-400 shrink-0" />
                          {rest.owner.phone || rest.phone}
                        </p>
                      )}
                    </div>
                    <div className="bg-white rounded-lg px-3 py-2 border border-gray-100">
                      <p className="text-[10px] uppercase font-bold text-gray-400">Store Terms</p>
                      <p className="text-gray-700 mt-0.5">
                        Min ₺{rest.minimumOrderAmount ?? 0} · Delivery ₺{rest.deliveryFee ?? 0} ·{' '}
                        {rest.estimatedPrepTime ?? 30}m prep
                      </p>
                    </div>
                    <div className="bg-white rounded-lg px-3 py-2 border border-gray-100">
                      <p className="text-[10px] uppercase font-bold text-gray-400">Submitted</p>
                      <p className="text-gray-700 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                        {new Date(req.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Related Menu Item Context Banner (for MENU_UPDATE / NEW_MENU_ITEM) */}
                  {req.relatedMenuItem && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2 text-xs text-blue-900">
                      <div className="flex items-center gap-2">
                        <UtensilsCrossed className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>
                          <strong>Target Dish:</strong> {req.relatedMenuItem.name} (
                          {req.relatedMenuItem.category}) · Current Live Price:{' '}
                          <strong>₺{req.relatedMenuItem.price.toFixed(2)}</strong>
                        </span>
                      </div>
                      <span className="px-2 py-0.5 bg-white text-blue-800 border border-blue-200 rounded-full text-[10px] font-bold">
                        Item Status: {req.relatedMenuItem.approvalStatus}
                      </span>
                    </div>
                  )}
                </div>

                {/* Detailed Visual & Structured Diff Body */}
                <div className="p-5 space-y-4">
                  <DiffInspector
                    original={req.originalData}
                    proposed={req.data}
                    type={req.type}
                  />
                  {req.status === 'REVERTED' && (
                    <div className="p-3.5 bg-purple-50 rounded-xl text-sm text-purple-900 border border-purple-200 flex items-start gap-2">
                      <RotateCcw className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Reverted to Previous State</strong>
                        {req.revertedByAdmin && (
                          <span className="text-xs text-purple-700 ml-1.5">
                            by {req.revertedByAdmin.name}
                            {req.revertedByAdmin.employeeNumber
                              ? ` (${req.revertedByAdmin.employeeNumber})`
                              : ''}
                          </span>
                        )}
                        {req.revertedAt && (
                          <span className="text-xs text-purple-600 ml-1.5">
                            · {new Date(req.revertedAt).toLocaleString()}
                          </span>
                        )}
                        {req.revertReason && <p className="mt-1 text-xs">{req.revertReason}</p>}
                      </div>
                    </div>
                  )}
                  {req.adminNote && req.status !== 'REVERTED' && (
                    <div className="p-3.5 bg-orange-50 rounded-xl text-sm text-orange-900 border border-orange-200 flex items-start gap-2">
                      <ArrowRight className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Admin Review Note:</strong> {req.adminNote}
                      </div>
                    </div>
                  )}
                </div>

                {/* Revert Footer for Approved Requests (City & Regional Admins) */}
                {req.status === 'APPROVED' && !isReadOnlyOversight && (
                  <div className="p-4 bg-amber-50/50 border-t border-amber-100 flex flex-wrap items-center justify-between gap-2.5">
                    <p className="text-xs text-amber-900">
                      Changed your mind or Regional Admin disapproved this edit? Restore the previous live values cleanly.
                    </p>
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => {
                        setActiveRequest(req);
                        setActionType('REVERT');
                        setNote('');
                      }}
                      className="px-4 py-2 bg-white border border-amber-300 text-amber-800 rounded-xl hover:bg-amber-100 font-semibold text-xs inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" /> Revert to Previous
                    </button>
                  </div>
                )}

                {/* Action Footer */}
                {isActionable && (
                  <div className="p-4 bg-gray-50 border-t border-gray-100 flex flex-wrap justify-end gap-2.5">
                    {req.assignedAdminId &&
                      (isReadOnlyOversight ||
                        adminTier === 'REGION' ||
                        req.assignedAdminId === currentAdminId) && (
                        <button
                          type="button"
                          disabled={processingId === req.id}
                          onClick={() => executeAction(req.id, 'UNCLAIM')}
                          className="px-4 py-2 bg-white border border-purple-200 text-purple-700 rounded-xl hover:bg-purple-50 font-medium text-sm inline-flex items-center gap-1.5"
                        >
                          <UserMinus className="w-4 h-4" /> Unclaim Request
                        </button>
                      )}
                    {!isReadOnlyOversight && (
                      <>
                        {(!req.assignedAdminId ||
                          (adminTier === 'REGION' && req.assignedAdminId !== currentAdminId)) && (
                          <button
                            type="button"
                            disabled={processingId === req.id}
                            onClick={() => executeAction(req.id, 'CLAIM')}
                            className="px-4 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl hover:bg-indigo-100 font-medium text-sm inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-4 h-4" />{' '}
                            {req.assignedAdminId ? 'Reclaim for Review' : 'Claim for Review'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={processingId === req.id}
                          onClick={() => {
                            setActiveRequest(req);
                            setActionType('REQUEST_CHANGES');
                            setNote('');
                          }}
                          className="px-4 py-2 bg-white border border-orange-200 text-orange-700 rounded-xl hover:bg-orange-50 font-medium text-sm inline-flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-4 h-4" /> Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={processingId === req.id}
                          onClick={() => {
                            setActiveRequest(req);
                            setActionType('REJECT');
                            setNote('');
                          }}
                          className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-xl hover:bg-red-50 font-medium text-sm inline-flex items-center gap-1.5"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                        <button
                          type="button"
                          disabled={processingId === req.id}
                          onClick={() => {
                            if (confirm(`Approve and apply these adjustments live to ${rest.name}?`)) {
                              void executeAction(req.id, 'APPROVE');
                            }
                          }}
                          className="px-5 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 font-semibold text-sm inline-flex items-center gap-1.5"
                        >
                          {processingId === req.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          Approve &amp; Apply Live
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Feedback Modal (Reject / Request Changes) */}
      <AnimatePresence>
        {activeRequest && actionType && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-1">
                  {actionType === 'REJECT'
                    ? 'Reject Adjustment Request'
                    : actionType === 'REVERT'
                      ? 'Revert Approved Edit to Previous State'
                      : 'Request Partner Changes'}
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  {actionType === 'REVERT' ? (
                    <>
                      This will restore the previous live values on{' '}
                      <strong>{activeRequest.restaurant.name}</strong> (or hide a newly published
                      dish) and notify the restaurant owner with your explanation.
                    </>
                  ) : (
                    <>
                      Provide clear feedback for <strong>{activeRequest.restaurant.name}</strong>.
                      They will receive an instant in-app notification.
                    </>
                  )}
                </p>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    actionType === 'REVERT'
                      ? 'Explain why this approved edit is being reverted (e.g. Regional Admin disapproved the change)...'
                      : 'Explain what needs correction or why this adjustment was rejected...'
                  }
                  className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none h-32 resize-none text-sm"
                  autoFocus
                />
              </div>
              <div className="p-4 bg-gray-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRequest(null);
                    setActionType(null);
                  }}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => executeAction(activeRequest.id, actionType, note.trim())}
                  disabled={note.trim().length < 3 || processingId === activeRequest.id}
                  className={`px-4 py-2 text-sm text-white rounded-xl font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                    actionType === 'REJECT'
                      ? 'bg-red-600 hover:bg-red-700'
                      : actionType === 'REVERT'
                        ? 'bg-purple-600 hover:bg-purple-700'
                        : 'bg-orange-500 hover:bg-orange-600'
                  }`}
                >
                  {processingId === activeRequest.id && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  {actionType === 'REJECT'
                    ? 'Confirm Reject'
                    : actionType === 'REVERT'
                      ? 'Confirm Revert to Previous'
                      : 'Send Feedback'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
