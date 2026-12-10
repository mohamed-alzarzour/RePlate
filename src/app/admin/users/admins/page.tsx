'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  Shield,
  Trash2,
  Loader2,
  X,
  Pencil,
  Check,
  AlertCircle,
  Ban,
  ShieldCheck,
  Phone,
  Mail,
  BadgeCheck,
  Building2,
  Globe,
  Crown,
  Search,
  Lock,
  MapPin,
  Clock,
  FileText,
  ScrollText,
  GitBranch,
} from 'lucide-react';
import {
  WORLD_CITY_REGIONS,
  ALL_PRESET_WORLD_CITIES,
  ADMIN_DEPARTMENTS,
  splitFullName,
} from '@/lib/world-cities';
import { MAX_CITY_ADMIN_CITIES, type AdminTier } from '@/lib/admin-hierarchy';

interface AdminUser {
  id: string;
  name: string;
  surname: string | null;
  email: string;
  phone: string | null;
  employeeNumber: string | null;
  department: string | null;
  jobTitle: string | null;
  adminNotes: string | null;
  adminTier: AdminTier | string;
  adminScopeRegion: string | null;
  supervisorId: string | null;
  supervisor?: {
    id: string;
    name: string;
    email: string;
    employeeNumber: string | null;
  } | null;
  role: string;
  isActive: boolean;
  adminJurisdiction: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

interface PyramidAccessPickerProps {
  tier: AdminTier;
  onTierChange: (tier: AdminTier) => void;
  scopeRegion: string;
  onScopeRegionChange: (region: string) => void;
  supervisorId: string;
  onSupervisorIdChange: (id: string) => void;
  selectedCities: string[];
  onCitiesChange: (cities: string[]) => void;
  regionAdminOptions: AdminUser[];
  excludeAdminId?: string;
  regionalLockedMode?: {
    regionName: string;
    allowedCities: string[];
  } | null;
}

function PyramidAccessPicker({
  tier,
  onTierChange,
  scopeRegion,
  onScopeRegionChange,
  supervisorId,
  onSupervisorIdChange,
  selectedCities,
  onCitiesChange,
  regionAdminOptions,
  excludeAdminId,
  regionalLockedMode = null,
}: PyramidAccessPickerProps) {
  const [activeRegionTab, setActiveRegionTab] = useState<string>('all');
  const [cityQuery, setCityQuery] = useState('');
  const [customCity, setCustomCity] = useState('');

  const filteredPresetCities = useMemo(() => {
    const base =
      regionalLockedMode && regionalLockedMode.allowedCities.length > 0
        ? regionalLockedMode.allowedCities
        : activeRegionTab === 'all'
          ? ALL_PRESET_WORLD_CITIES
          : WORLD_CITY_REGIONS.find((r) => r.id === activeRegionTab)?.cities || [];
    const q = cityQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((c) => c.toLowerCase().includes(q));
  }, [activeRegionTab, cityQuery, regionalLockedMode]);

  const atCityLimit = tier === 'CITY' && selectedCities.length >= MAX_CITY_ADMIN_CITIES;

  const toggleCity = (city: string) => {
    const exists = selectedCities.some(
      (c) => c.toLocaleLowerCase('tr-TR') === city.toLocaleLowerCase('tr-TR')
    );
    if (exists) {
      onCitiesChange(
        selectedCities.filter(
          (c) => c.toLocaleLowerCase('tr-TR') !== city.toLocaleLowerCase('tr-TR')
        )
      );
    } else {
      if (tier === 'CITY' && selectedCities.length >= MAX_CITY_ADMIN_CITIES) {
        return;
      }
      onCitiesChange([...selectedCities, city]);
    }
  };

  const addCustomCity = () => {
    const trimmed = customCity.trim();
    if (!trimmed) return;
    if (tier === 'CITY' && selectedCities.length >= MAX_CITY_ADMIN_CITIES) {
      return;
    }
    const exists = selectedCities.some(
      (c) => c.toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR')
    );
    if (!exists) {
      onCitiesChange([...selectedCities, trimmed]);
    }
    setCustomCity('');
  };

  const selectAllInRegion = (regionLabel: string) => {
    const found = WORLD_CITY_REGIONS.find(
      (r) => r.label.toLowerCase() === regionLabel.toLowerCase()
    );
    if (!found) return;
    const merged = Array.from(new Set([...selectedCities, ...found.cities]));
    onCitiesChange(merged);
  };

  const selectableSupervisors = regionAdminOptions.filter((a) => a.id !== excludeAdminId);

  return (
    <div className="space-y-3 border border-gray-200 rounded-xl p-3.5 bg-gray-50/70">
      {/* 3-Tier Pyramid Access Selector (Global Admin) or Locked Regional City Admin Banner */}
      {regionalLockedMode ? (
        <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900 flex items-start gap-2">
          <MapPin className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <strong>
              Normal Admin · City Access (1–{MAX_CITY_ADMIN_CITIES} cities) —{' '}
              {regionalLockedMode.regionName}
            </strong>
            <p className="text-[11px] text-indigo-700 mt-0.5">
              This City Admin will automatically report to you and be scoped strictly within{' '}
              <strong>{regionalLockedMode.regionName}</strong>.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              onTierChange('CITY');
              if (selectedCities.length > MAX_CITY_ADMIN_CITIES) {
                onCitiesChange(selectedCities.slice(0, MAX_CITY_ADMIN_CITIES));
              }
            }}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              tier === 'CITY'
                ? 'bg-white border-blue-500 ring-2 ring-blue-100'
                : 'bg-white/60 border-gray-200 text-gray-600 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-xs text-gray-900">
              <MapPin className="w-3.5 h-3.5 text-blue-600" />
              Normal Admin · City (1–{MAX_CITY_ADMIN_CITIES})
            </div>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Manages up to {MAX_CITY_ADMIN_CITIES} independent cities &amp; views own logs.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onTierChange('REGION')}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              tier === 'REGION'
                ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-100'
                : 'bg-white/60 border-gray-200 text-gray-600 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-xs text-indigo-900">
              <Globe className="w-3.5 h-3.5 text-indigo-600" />
              Normal Admin · Region
            </div>
            <p className="text-[11px] text-indigo-700/80 mt-0.5">
              Covers a country/region + optional direct cities &amp; supervises City Admins below.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              onTierChange('GLOBAL');
              onCitiesChange([]);
              onScopeRegionChange('');
              onSupervisorIdChange('');
            }}
            className={`p-2.5 rounded-xl border text-left transition-all ${
              tier === 'GLOBAL'
                ? 'bg-purple-50 border-purple-500 ring-2 ring-purple-100'
                : 'bg-white/60 border-gray-200 text-gray-600 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-xs text-purple-900">
              <Crown className="w-3.5 h-3.5 text-purple-600" />
              Super Admin · Global
            </div>
            <p className="text-[11px] text-purple-700/80 mt-0.5">
              Governance only (no city assignment). Creates admins, oversees platform &amp; handles admin escalations.
            </p>
          </button>
        </div>
      )}

      {tier === 'GLOBAL' ? (
        <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-800 flex items-start gap-2">
          <Crown className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
          <div>
            <strong>Super Admin (Global Governance — No Specific Cities):</strong> Oversees all
            admins, handles direct Admin-to-Admin support requests, views all audit logs, and has
            read-only oversight across all Users, Restaurants, Couriers, and Orders.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Country / Region Label + Optional Direct Supervisor (Global Admin only) */}
          {!regionalLockedMode && (
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                  Country / Region {tier === 'REGION' ? '*' : '(Optional)'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={scopeRegion}
                    onChange={(e) => onScopeRegionChange(e.target.value)}
                    required={tier === 'REGION'}
                    list="world-region-presets"
                    placeholder="e.g., Turkey, Europe, Germany, UAE..."
                    className="flex-1 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                  <datalist id="world-region-presets">
                    {WORLD_CITY_REGIONS.map((r) => (
                      <option key={r.id} value={r.label} />
                    ))}
                    <option value="United Kingdom" />
                    <option value="Germany" />
                    <option value="France" />
                    <option value="United States" />
                    <option value="Saudi Arabia" />
                    <option value="United Arab Emirates" />
                    <option value="Japan" />
                  </datalist>
                  {tier === 'REGION' &&
                    WORLD_CITY_REGIONS.some(
                      (r) => r.label.toLowerCase() === scopeRegion.trim().toLowerCase()
                    ) && (
                      <button
                        type="button"
                        onClick={() => selectAllInRegion(scopeRegion.trim())}
                        className="px-2.5 py-1.5 bg-indigo-100 text-indigo-800 rounded-lg text-[11px] font-semibold hover:bg-indigo-200 whitespace-nowrap"
                      >
                        + All Cities
                      </button>
                    )}
                </div>
              </div>

              {tier === 'CITY' && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                    Overseeing Region Admin (Pyramid Link)
                  </label>
                  <select
                    value={supervisorId}
                    onChange={(e) => onSupervisorIdChange(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                  >
                    <option value="">Auto-match by Region / Cities</option>
                    {selectableSupervisors.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} ({sup.adminScopeRegion || sup.adminJurisdiction.join(', ')})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Selected Cities Chips */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[11px] font-semibold uppercase text-gray-500">
                {tier === 'REGION'
                  ? `Direct Cities (Optional — ${selectedCities.length} selected)`
                  : `Assigned Cities (${selectedCities.length} / ${MAX_CITY_ADMIN_CITIES} max)`}
              </p>
              {atCityLimit && (
                <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                  Max {MAX_CITY_ADMIN_CITIES} cities reached for City Admin
                </span>
              )}
            </div>
            {selectedCities.length === 0 ? (
              <p
                className={`text-xs rounded-lg px-2.5 py-1.5 border ${
                  tier === 'REGION'
                    ? 'text-indigo-800 bg-indigo-50 border-indigo-200'
                    : 'text-amber-700 bg-amber-50 border-amber-200'
                }`}
              >
                {tier === 'REGION'
                  ? 'No direct cities selected — this Regional Admin will cover all cities in their Country/Region. You may optionally pick direct cities below too.'
                  : `Pick 1 to ${MAX_CITY_ADMIN_CITIES} cities below, or type any city in the world.`}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {selectedCities.map((city) => (
                  <span
                    key={city}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-600 text-white rounded-full text-xs font-medium"
                  >
                    {city}
                    <button
                      type="button"
                      onClick={() => toggleCity(city)}
                      aria-label={`Remove ${city}`}
                      className="hover:bg-purple-700 rounded-full p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Add ANY custom city worldwide (hidden when Regional Admin has a preset city list) */}
          {(!regionalLockedMode || regionalLockedMode.allowedCities.length === 0) && (
            <div className="flex gap-2">
              <input
                value={customCity}
                disabled={atCityLimit}
                onChange={(e) => setCustomCity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomCity();
                  }
                }}
                placeholder={
                  atCityLimit
                    ? `City Admin limit (${MAX_CITY_ADMIN_CITIES} cities) reached — remove one to add another`
                    : regionalLockedMode
                      ? `Type a city in ${regionalLockedMode.regionName}...`
                      : 'Type ANY city in the world (e.g., Berlin, Riyadh, Tokyo, Toronto)...'
                }
                className="flex-1 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100 disabled:text-gray-400"
              />
              <button
                type="button"
                disabled={atCityLimit || !customCity.trim()}
                onClick={addCustomCity}
                className="px-3 py-2 bg-purple-600 text-white rounded-lg text-xs font-semibold hover:bg-purple-700 whitespace-nowrap disabled:opacity-40"
              >
                + Add City
              </button>
            </div>
          )}

          {/* Continent Tabs + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {!regionalLockedMode ? (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setActiveRegionTab('all')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                    activeRegionTab === 'all'
                      ? 'bg-gray-900 text-white'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  All World
                </button>
                {WORLD_CITY_REGIONS.map((region) => (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => setActiveRegionTab(region.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                      activeRegionTab === region.id
                        ? 'bg-gray-900 text-white'
                        : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {region.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-indigo-700">
                Cities in {regionalLockedMode.regionName} ({filteredPresetCities.length})
              </span>
            )}
            <div className="relative w-full sm:w-44">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Filter cities..."
                className="w-full pl-8 pr-2.5 py-1 bg-white border border-gray-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Preset World City Pills */}
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
            {filteredPresetCities.map((city) => {
              const active = selectedCities.some(
                (c) => c.toLocaleLowerCase('tr-TR') === city.toLocaleLowerCase('tr-TR')
              );
              return (
                <button
                  key={city}
                  type="button"
                  disabled={!active && atCityLimit}
                  onClick={() => toggleCity(city)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-purple-600 text-white border-purple-600'
                      : atCityLimit
                        ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-purple-300'
                  }`}
                >
                  {city}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminManagementPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [isCurrentGlobalAdmin, setIsCurrentGlobalAdmin] = useState(false);
  const [canCreateCityAdmins, setCanCreateCityAdmins] = useState(false);
  const [currentAdminTier, setCurrentAdminTier] = useState<AdminTier>('CITY');
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
  const [currentAdminScopeRegion, setCurrentAdminScopeRegion] = useState<string | null>(null);
  const [callerEffectiveCities, setCallerEffectiveCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeNumber, setEmployeeNumber] = useState('');
  const [department, setDepartment] = useState<string>('Regional Operations');
  const [jobTitle, setJobTitle] = useState('City Operations Admin');
  const [adminNotes, setAdminNotes] = useState('');
  const [password, setPassword] = useState('');
  const [createTier, setCreateTier] = useState<AdminTier>('CITY');
  const [createScopeRegion, setCreateScopeRegion] = useState('');
  const [createSupervisorId, setCreateSupervisorId] = useState('');
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit staff profile & pyramid modal state
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editSurname, setEditSurname] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmployeeNumber, setEditEmployeeNumber] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [editTier, setEditTier] = useState<AdminTier>('CITY');
  const [editScopeRegion, setEditScopeRegion] = useState('');
  const [editSupervisorId, setEditSupervisorId] = useState('');
  const [editJurisdictions, setEditJurisdictions] = useState<string[]>([]);

  const fetchAdmins = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/manage-admins', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load admins');
      setAdmins(data.admins || []);
      setIsCurrentGlobalAdmin(Boolean(data.isCurrentGlobalAdmin));
      setCanCreateCityAdmins(Boolean(data.canCreateCityAdmins));
      setCurrentAdminTier((data.currentAdminTier as AdminTier) || 'CITY');
      setCurrentAdminId(data.currentAdminId || null);
      setCurrentAdminScopeRegion(data.currentAdminScopeRegion ?? null);
      setCallerEffectiveCities(data.callerEffectiveCities || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admins');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/manage-admins', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setAdmins(data.admins || []);
          setIsCurrentGlobalAdmin(Boolean(data.isCurrentGlobalAdmin));
          setCanCreateCityAdmins(Boolean(data.canCreateCityAdmins));
          setCurrentAdminTier((data.currentAdminTier as AdminTier) || 'CITY');
          setCurrentAdminId(data.currentAdminId || null);
          setCurrentAdminScopeRegion(data.currentAdminScopeRegion ?? null);
          setCallerEffectiveCities(data.callerEffectiveCities || []);
        } else {
          setError(data.error || 'Failed to load admins');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const resolveRowTier = (admin: AdminUser): AdminTier => {
    if (admin.adminTier === 'REGION') return 'REGION';
    if (admin.adminTier === 'CITY') return 'CITY';
    if (admin.adminJurisdiction.length === 0 || admin.adminTier === 'GLOBAL') return 'GLOBAL';
    return 'CITY';
  };

  const canManageRow = (admin: AdminUser): boolean => {
    if (isCurrentGlobalAdmin) return true;
    if (currentAdminTier === 'REGION') {
      return admin.id !== currentAdminId && resolveRowTier(admin) === 'CITY';
    }
    return false;
  };

  const regionalLockedMode =
    !isCurrentGlobalAdmin && currentAdminTier === 'REGION'
      ? {
          regionName: currentAdminScopeRegion || 'Your Region',
          allowedCities: callerEffectiveCities,
        }
      : null;

  const regionAdminOptions = useMemo(
    () => admins.filter((a) => resolveRowTier(a) === 'REGION'),
    [admins]
  );

  const resetCreateForm = () => {
    setFirstName('');
    setSurname('');
    setEmail('');
    setPhone('');
    setEmployeeNumber('');
    setDepartment('Regional Operations');
    setJobTitle('City Operations Admin');
    setAdminNotes('');
    setPassword('');
    setCreateTier('CITY');
    setCreateScopeRegion(currentAdminTier === 'REGION' ? currentAdminScopeRegion || '' : '');
    setCreateSupervisorId(currentAdminTier === 'REGION' ? currentAdminId || '' : '');
    setJurisdictions([]);
    setFormError(null);
  };

  const openEditModal = (admin: AdminUser) => {
    const parts = splitFullName(admin.name, admin.surname);
    const tier = resolveRowTier(admin);
    setEditingAdmin(admin);
    setEditFirstName(parts.firstName);
    setEditSurname(parts.lastName);
    setEditPhone(admin.phone || '');
    setEditEmployeeNumber(admin.employeeNumber || '');
    setEditDepartment(admin.department || 'Regional Operations');
    setEditJobTitle(admin.jobTitle || '');
    setEditAdminNotes(admin.adminNotes || '');
    setEditTier(tier);
    setEditScopeRegion(admin.adminScopeRegion || '');
    setEditSupervisorId(admin.supervisorId || '');
    setEditJurisdictions(admin.adminJurisdiction);
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (createTier === 'REGION' && !createScopeRegion.trim()) {
      setFormError('Please specify a country or region for a Regional Admin account.');
      return;
    }
    if (createTier === 'CITY') {
      if (jurisdictions.length === 0) {
        setFormError('Please assign at least one city for a City Admin account.');
        return;
      }
      if (jurisdictions.length > MAX_CITY_ADMIN_CITIES) {
        setFormError(`A city-level Normal Admin can be assigned at most ${MAX_CITY_ADMIN_CITIES} cities.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: firstName.trim(),
          surname: surname.trim(),
          email: email.trim(),
          phone: phone.trim(),
          employeeNumber: employeeNumber.trim(),
          department: department.trim() || null,
          jobTitle: jobTitle.trim() || null,
          adminNotes: adminNotes.trim() || null,
          password,
          adminTier: createTier,
          adminScopeRegion: createTier === 'GLOBAL' ? null : createScopeRegion.trim() || null,
          supervisorId: createTier === 'CITY' ? createSupervisorId || null : null,
          adminJurisdiction: createTier === 'GLOBAL' ? [] : jurisdictions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create admin');
      setCreateOpen(false);
      resetCreateForm();
      await fetchAdmins();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create admin');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    setFormError(null);

    if (editTier === 'REGION' && !editScopeRegion.trim()) {
      setFormError('Please specify a country or region for a Regional Admin account.');
      return;
    }
    if (editTier === 'CITY') {
      if (editJurisdictions.length === 0) {
        setFormError('Please assign at least one city for a City Admin account.');
        return;
      }
      if (editJurisdictions.length > MAX_CITY_ADMIN_CITIES) {
        setFormError(`A city-level Normal Admin can be assigned at most ${MAX_CITY_ADMIN_CITIES} cities.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/manage-admins', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingAdmin.id,
          firstName: editFirstName.trim(),
          surname: editSurname.trim() || null,
          phone: editPhone.trim() || null,
          employeeNumber: editEmployeeNumber.trim() || null,
          department: editDepartment.trim() || null,
          jobTitle: editJobTitle.trim() || null,
          ...(isCurrentGlobalAdmin ? { adminNotes: editAdminNotes.trim() || null } : {}),
          adminTier: editTier,
          adminScopeRegion: editTier === 'GLOBAL' ? null : editScopeRegion.trim() || null,
          supervisorId: editTier === 'CITY' ? editSupervisorId || null : null,
          adminJurisdiction: editTier === 'GLOBAL' ? [] : editJurisdictions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update admin');
      setEditingAdmin(null);
      await fetchAdmins();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (admin: AdminUser) => {
    setBusyId(admin.id);
    try {
      const res = await fetch('/api/admin/manage-admins', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: admin.id, isActive: !admin.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      await fetchAdmins();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (admin: AdminUser) => {
    if (!confirm(`Revoke admin privileges for ${admin.name}? Their role will become CUSTOMER.`)) {
      return;
    }
    setBusyId(admin.id);
    try {
      const res = await fetch(`/api/admin/manage-admins?id=${encodeURIComponent(admin.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke admin');
      await fetchAdmins();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to revoke admin');
    } finally {
      setBusyId(null);
    }
  };

  const filteredAdmins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? admins
      : admins.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            (a.surname || '').toLowerCase().includes(q) ||
            a.email.toLowerCase().includes(q) ||
            (a.phone || '').toLowerCase().includes(q) ||
            (a.employeeNumber || '').toLowerCase().includes(q) ||
            (a.adminScopeRegion || '').toLowerCase().includes(q) ||
            a.adminJurisdiction.some((c) => c.toLowerCase().includes(q))
        );
    const rank: Record<AdminTier, number> = { GLOBAL: 0, REGION: 1, CITY: 2 };
    return [...list].sort((a, b) => rank[resolveRowTier(a)] - rank[resolveRowTier(b)]);
  }, [admins, searchQuery]);

  const superAdminCount = admins.filter((a) => resolveRowTier(a) === 'GLOBAL').length;
  const regionAdminCount = admins.filter((a) => resolveRowTier(a) === 'REGION').length;
  const cityAdminCount = admins.filter((a) => resolveRowTier(a) === 'CITY').length;

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2 text-gray-900">
            <Shield className="w-6 h-6 text-purple-600" />
            {isCurrentGlobalAdmin
              ? 'Admin Management Pyramid & Staff Directory'
              : 'My Regional Team & City Admin Logs'}
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {isCurrentGlobalAdmin
              ? 'Top-down pyramid: Super Admin (Global) → Normal Admin (Region Access) → Normal Admin (City Access)'
              : 'View City-level Normal Admins under your regional scope and inspect their audit logs'}
          </p>
        </div>
        {(isCurrentGlobalAdmin || canCreateCityAdmins) && (
          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
            className="px-4 py-2.5 bg-purple-600 text-white rounded-xl font-semibold text-sm hover:bg-purple-700 inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {isCurrentGlobalAdmin ? 'Create Admin Account' : 'Create City Admin'}
          </button>
        )}
      </div>

      {/* RBAC Notice for Non-Global Admins */}
      {!isCurrentGlobalAdmin && (
        <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl text-sm text-indigo-900 flex items-start gap-3">
          <Lock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              {currentAdminTier === 'REGION'
                ? `Regional Admin · Team Management (${currentAdminScopeRegion || 'Assigned Region'})`
                : 'Super Administrator Access Required'}
            </p>
            <p className="text-xs text-indigo-800 mt-0.5">
              {currentAdminTier === 'REGION'
                ? 'You can create, edit, deactivate, and inspect audit logs for City Admins strictly within your assigned region. Only Global Super Admins can create Regional or Global admin accounts.'
                : 'Only Super Admins and Regional Admins can create administrator accounts. You may view your own activity logs in Audit Logs.'}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* 3-Tier Pyramid Summary + Search */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isCurrentGlobalAdmin && (
          <div className="bg-white rounded-2xl border border-purple-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-purple-600 uppercase font-bold">Tier 1 · Super Admin</p>
              <p className="text-2xl font-bold text-purple-700 mt-0.5">{superAdminCount}</p>
              <p className="text-[11px] text-gray-500">Global · Sees all logs</p>
            </div>
            <div className="p-3 bg-purple-50 rounded-xl">
              <Crown className="w-5 h-5 text-purple-600" />
            </div>
          </div>
        )}
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-indigo-600 uppercase font-bold">
              Tier 2 · Region Access
            </p>
            <p className="text-2xl font-bold text-indigo-700 mt-0.5">{regionAdminCount}</p>
            <p className="text-[11px] text-gray-500">Normal Admin · Team logs</p>
          </div>
          <div className="p-3 bg-indigo-50 rounded-xl">
            <Globe className="w-5 h-5 text-indigo-600" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-blue-600 uppercase font-bold">Tier 3 · City Access</p>
            <p className="text-2xl font-bold text-blue-700 mt-0.5">{cityAdminCount}</p>
            <p className="text-[11px] text-gray-500">Normal Admin · Own logs</p>
          </div>
          <div className="p-3 bg-blue-50 rounded-xl">
            <MapPin className="w-5 h-5 text-blue-600" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, emp #, region, city..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Detailed Staff Directory Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3.5 text-left">Admin Staff &amp; ID</th>
                <th className="px-5 py-3.5 text-left">Contact Info</th>
                <th className="px-5 py-3.5 text-left">Pyramid Access Level</th>
                <th className="px-5 py-3.5 text-left">Region &amp; Cities</th>
                <th className="px-5 py-3.5 text-left">Status &amp; Activity</th>
                <th className="px-5 py-3.5 text-right">Logs &amp; Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredAdmins.map((admin) => {
                const rowTier = resolveRowTier(admin);
                const isSelf = admin.id === currentAdminId;
                return (
                  <tr key={admin.id} className="hover:bg-gray-50/70 align-top">
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                            rowTier === 'GLOBAL'
                              ? 'bg-purple-100 text-purple-700'
                              : rowTier === 'REGION'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {admin.name
                            .split(' ')
                            .map((p) => p[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-gray-900">{admin.name}</p>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-[10px] font-semibold">
                                YOU
                              </span>
                            )}
                          </div>
                          {admin.employeeNumber ? (
                            <p className="text-xs text-gray-600 font-mono inline-flex items-center gap-1 mt-0.5">
                              <BadgeCheck className="w-3.5 h-3.5 text-purple-500" />
                              {admin.employeeNumber}
                            </p>
                          ) : (
                            <p className="text-xs text-gray-400 mt-0.5">No Employee #</p>
                          )}
                          {isCurrentGlobalAdmin && admin.adminNotes && (
                            <p className="text-[11px] text-gray-500 mt-1 flex items-start gap-1 max-w-xs">
                              <FileText className="w-3 h-3 text-gray-400 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{admin.adminNotes}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4 space-y-1">
                      <a
                        href={`mailto:${admin.email}`}
                        className="text-xs text-gray-700 hover:text-purple-600 flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        {admin.email}
                      </a>
                      {admin.phone ? (
                        <a
                          href={`tel:${admin.phone}`}
                          className="text-xs text-gray-700 hover:text-purple-600 flex items-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          {admin.phone}
                        </a>
                      ) : (
                        <span className="text-xs text-gray-400 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                          Not provided
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 space-y-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          rowTier === 'GLOBAL'
                            ? 'bg-purple-100 text-purple-800 border border-purple-200'
                            : rowTier === 'REGION'
                              ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              : 'bg-blue-50 text-blue-800 border border-blue-200'
                        }`}
                      >
                        {rowTier === 'GLOBAL' ? (
                          <Crown className="w-3 h-3" />
                        ) : rowTier === 'REGION' ? (
                          <Globe className="w-3 h-3" />
                        ) : (
                          <Shield className="w-3 h-3" />
                        )}
                        {rowTier === 'GLOBAL'
                          ? 'Super Admin (Global)'
                          : rowTier === 'REGION'
                            ? 'Normal Admin · Region Access'
                            : 'Normal Admin · City Access'}
                      </span>
                      {admin.jobTitle && (
                        <p className="text-xs font-medium text-gray-800">{admin.jobTitle}</p>
                      )}
                      {admin.department && (
                        <p className="text-xs text-gray-500 flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-gray-400" />
                          {admin.department}
                        </p>
                      )}
                      {admin.supervisor && (
                        <p className="text-[11px] text-indigo-700 flex items-center gap-1">
                          <GitBranch className="w-3 h-3" />
                          Reports to: {admin.supervisor.name}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 space-y-1.5">
                      {admin.adminScopeRegion && (
                        <p className="text-xs font-semibold text-indigo-800">
                          Region: {admin.adminScopeRegion}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {rowTier === 'GLOBAL' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 text-purple-700 rounded-lg text-xs border border-purple-200 font-semibold">
                            <Globe className="w-3.5 h-3.5" />
                            Global (All World Cities)
                          </span>
                        ) : (
                          admin.adminJurisdiction.map((city) => (
                            <span
                              key={city}
                              className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs border border-blue-200 font-medium"
                            >
                              {city}
                            </span>
                          ))
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 space-y-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                          admin.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {admin.isActive ? 'Active' : 'Deactivated'}
                      </span>
                      <p className="text-[11px] text-gray-500 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-gray-400" />
                        Last login:{' '}
                        {admin.lastLoginAt
                          ? new Date(admin.lastLoginAt).toLocaleDateString()
                          : 'Never'}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Added {new Date(admin.createdAt).toLocaleDateString()}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/admin/logs?adminId=${encodeURIComponent(admin.id)}`}
                          className="px-2.5 py-1.5 text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg inline-flex items-center gap-1"
                          title={`Inspect audit logs for ${admin.name}`}
                        >
                          <ScrollText className="w-3.5 h-3.5" />
                          Logs
                        </Link>
                        {canManageRow(admin) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(admin)}
                              className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                              title="Edit staff profile & city assignment"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === admin.id}
                                  onClick={() => handleToggleActive(admin)}
                                  className="p-2 text-amber-700 hover:bg-amber-50 rounded-lg disabled:opacity-40"
                                  title={admin.isActive ? 'Deactivate admin' : 'Reactivate admin'}
                                >
                                  {admin.isActive ? (
                                    <Ban className="w-4 h-4" />
                                  ) : (
                                    <ShieldCheck className="w-4 h-4 text-green-600" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === admin.id}
                                  onClick={() => handleRevoke(admin)}
                                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-40"
                                  title="Revoke admin privileges"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Admin Modal (Global Admin or Regional Admin creating City Admin) */}
      {createOpen && (isCurrentGlobalAdmin || canCreateCityAdmins) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {isCurrentGlobalAdmin
                    ? 'Create Administrator Account'
                    : `Create City Admin (${currentAdminScopeRegion || 'Your Region'})`}
                </h3>
                <p className="text-xs text-gray-500">
                  {isCurrentGlobalAdmin
                    ? 'Register verified staff details and place them in the 3-tier management pyramid'
                    : 'Register a subordinate City Admin (1–3 cities) strictly inside your regional scope'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4 text-sm overflow-y-auto">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs">
                  {formError}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    First Name *
                  </label>
                  <input
                    required
                    minLength={2}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ayşe"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Surname *
                  </label>
                  <input
                    required
                    minLength={2}
                    value={surname}
                    onChange={(e) => setSurname(e.target.value)}
                    placeholder="Yılmaz"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Personal / Corporate Email *
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ayse.yilmaz@replate.com"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Personal Phone Number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+90 555 123 4567"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Employee Number *
                  </label>
                  <input
                    required
                    value={employeeNumber}
                    onChange={(e) => setEmployeeNumber(e.target.value)}
                    placeholder="ADM-2026-005"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                  >
                    {ADMIN_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Job Title
                  </label>
                  <input
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="City Operations Admin"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Strong Initial Password *
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower, number & symbol"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Must include uppercase, lowercase, digit, and special character (e.g., RePlate#2026).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Pyramid Access Level &amp; Global City Assignment
                </label>
                <PyramidAccessPicker
                  tier={createTier}
                  onTierChange={setCreateTier}
                  scopeRegion={createScopeRegion}
                  onScopeRegionChange={setCreateScopeRegion}
                  supervisorId={createSupervisorId}
                  onSupervisorIdChange={setCreateSupervisorId}
                  selectedCities={jurisdictions}
                  onCitiesChange={setJurisdictions}
                  regionAdminOptions={regionAdminOptions}
                  regionalLockedMode={regionalLockedMode}
                />
              </div>

              {isCurrentGlobalAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Internal Staff Notes (Optional — visible only to Super Admins)
                  </label>
                  <textarea
                    rows={2}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Authorization scope, shift hours, reporting manager..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Create Administrator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Admin Profile & Pyramid Access Modal */}
      {editingAdmin && canManageRow(editingAdmin) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Edit Admin Staff Profile: {editingAdmin.name}
                </h3>
                <p className="text-xs text-gray-500">{editingAdmin.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAdmin(null)}
                aria-label="Close edit modal"
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 text-sm overflow-y-auto">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs">
                  {formError}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    First Name *
                  </label>
                  <input
                    required
                    minLength={2}
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Surname</label>
                  <input
                    value={editSurname}
                    onChange={(e) => setEditSurname(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Personal Phone Number
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+90 555 123 4567"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Employee Number
                  </label>
                  <input
                    value={editEmployeeNumber}
                    onChange={(e) => setEditEmployeeNumber(e.target.value)}
                    placeholder="ADM-2026-005"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Department
                  </label>
                  <select
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
                  >
                    {ADMIN_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Job Title
                  </label>
                  <input
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Pyramid Access Level &amp; Global City Assignment
                </label>
                <PyramidAccessPicker
                  tier={editTier}
                  onTierChange={setEditTier}
                  scopeRegion={editScopeRegion}
                  onScopeRegionChange={setEditScopeRegion}
                  supervisorId={editSupervisorId}
                  onSupervisorIdChange={setEditSupervisorId}
                  selectedCities={editJurisdictions}
                  onCitiesChange={setEditJurisdictions}
                  regionAdminOptions={regionAdminOptions}
                  excludeAdminId={editingAdmin.id}
                  regionalLockedMode={regionalLockedMode}
                />
              </div>

              {isCurrentGlobalAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Internal Staff Notes
                  </label>
                  <textarea
                    rows={2}
                    value={editAdminNotes}
                    onChange={(e) => setEditAdminNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingAdmin(null)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-purple-600 text-white rounded-xl font-semibold hover:bg-purple-700 inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
