// Regional Distance-Based Delivery Pricing Panel (Embedded inside /admin/couriers?tab=pricing)
// Tier-2 Regional Admins configure currency, commercial rates & customizable distance zones for their region + city overrides.
// Tier-1 Global Super Admins & Tier-3 City Admins view active schedules in read-only mode.
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Truck,
  Plus,
  Trash2,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Globe,
  MapPin,
  Lock,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import {
  CURRENCY_PRESETS,
  DEFAULT_REGIONAL_PRICING_CONFIG,
  formatCurrencyAmount,
  resolveDeliveryFeeForDistance,
  type DeliveryPricingConfig,
  type DeliveryPricingTier,
  type OutOfRangePolicy,
} from '@/lib/delivery-pricing';
import { COMMON_IANA_TIMEZONES, getDefaultTimezoneForRegion } from '@/lib/world-countries';
import { isStripeCardCurrencySupported } from '@/lib/currency';

interface PricingRuleRecord extends DeliveryPricingConfig {
  id: string;
  updatedAt?: string;
  updatedByAdmin?: {
    id: string;
    name: string;
    email: string;
    employeeNumber: string | null;
  } | null;
}

export function DeliveryPricingPanel() {
  const [rules, setRules] = useState<PricingRuleRecord[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [callerRegion, setCallerRegion] = useState<string | null>(null);
  const [effectiveCities, setEffectiveCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active editor state (Regional Admin)
  const [selectedCityKey, setSelectedCityKey] = useState<string>(''); // "" = region default
  const [currencyCode, setCurrencyCode] = useState(DEFAULT_REGIONAL_PRICING_CONFIG.currencyCode);
  const [currencySymbol, setCurrencySymbol] = useState(
    DEFAULT_REGIONAL_PRICING_CONFIG.currencySymbol
  );
  const [timezone, setTimezone] = useState('UTC');
  const [serviceFeePct, setServiceFeePct] = useState<number>(5);
  const [taxPct, setTaxPct] = useState<number>(8);
  const [minOrderFloor, setMinOrderFloor] = useState<number>(0);
  const [tiers, setTiers] = useState<DeliveryPricingTier[]>(
    DEFAULT_REGIONAL_PRICING_CONFIG.tiers.map((t) => ({ ...t }))
  );
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(
    DEFAULT_REGIONAL_PRICING_CONFIG.maxDistanceKm
  );
  const [outOfRangePolicy, setOutOfRangePolicy] = useState<OutOfRangePolicy>('SURCHARGE');
  const [overflowFee, setOverflowFee] = useState<number>(
    DEFAULT_REGIONAL_PRICING_CONFIG.overflowFee
  );
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Interactive distance simulator
  const [simKm, setSimKm] = useState<number>(2.5);

  const hydrateEditorForScope = useCallback(
    (cityKey: string, ruleList: PricingRuleRecord[], regionName: string | null) => {
      const exact = ruleList.find(
        (r) =>
          (!regionName || r.region.toLowerCase() === regionName.toLowerCase()) &&
          r.city.toLowerCase() === cityKey.toLowerCase()
      );
      const regionDefault = ruleList.find(
        (r) =>
          (!regionName || r.region.toLowerCase() === regionName.toLowerCase()) && r.city === ''
      );
      const source = exact || regionDefault || DEFAULT_REGIONAL_PRICING_CONFIG;
      setCurrencyCode(source.currencyCode);
      setCurrencySymbol(source.currencySymbol);
      setTimezone(
        source.timezone ||
          getDefaultTimezoneForRegion(regionName || source.region, cityKey || null)
      );
      setServiceFeePct(Math.round((source.serviceFeeRate ?? 0.05) * 100 * 100) / 100);
      setTaxPct(Math.round((source.taxRate ?? 0.08) * 100 * 100) / 100);
      setMinOrderFloor(source.minOrderFloor ?? 0);
      setTiers(source.tiers.map((t) => ({ ...t })));
      setMaxDistanceKm(source.maxDistanceKm);
      setOutOfRangePolicy(source.outOfRangePolicy);
      setOverflowFee(source.overflowFee);
    },
    []
  );

  const loadRules = useCallback(
    async (preserveCityKey?: string) => {
      try {
        const res = await fetch('/api/admin/delivery-pricing', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load delivery pricing');
        const list: PricingRuleRecord[] = data.rules || [];
        setRules(list);
        setCanEdit(Boolean(data.canEdit));
        setAdminTier(data.adminTier || 'CITY');
        setCallerRegion(data.callerRegion ?? null);
        setEffectiveCities(data.effectiveCities || []);
        const targetCity = preserveCityKey !== undefined ? preserveCityKey : selectedCityKey;
        hydrateEditorForScope(targetCity, list, data.callerRegion ?? null);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load delivery pricing');
      } finally {
        setLoading(false);
      }
    },
    [hydrateEditorForScope, selectedCityKey]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/delivery-pricing', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load delivery pricing');
        const list: PricingRuleRecord[] = data.rules || [];
        setRules(list);
        setCanEdit(Boolean(data.canEdit));
        setAdminTier(data.adminTier || 'CITY');
        setCallerRegion(data.callerRegion ?? null);
        setEffectiveCities(data.effectiveCities || []);
        hydrateEditorForScope('', list, data.callerRegion ?? null);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load delivery pricing');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateEditorForScope]);

  const handleScopeSwitch = (nextCityKey: string) => {
    setSelectedCityKey(nextCityKey);
    setSuccessMsg(null);
    setError(null);
    hydrateEditorForScope(nextCityKey, rules, callerRegion);
  };

  const handleCurrencyPresetChange = (code: string) => {
    const preset = CURRENCY_PRESETS.find((c) => c.code === code);
    if (preset) {
      setCurrencyCode(preset.code);
      setCurrencySymbol(preset.symbol);
    } else {
      setCurrencyCode(code);
    }
  };

  const updateTier = (idx: number, patch: Partial<DeliveryPricingTier>) => {
    setTiers((prev) => {
      const next = prev.map((t, i) => (i === idx ? { ...t, ...patch } : t));
      if (typeof patch.maxKm === 'number' && Number.isFinite(patch.maxKm)) {
        const highestMax = next.reduce((acc, item) => Math.max(acc, item.maxKm), 0);
        if (highestMax > maxDistanceKm) {
          setMaxDistanceKm(highestMax);
        }
      }
      return next;
    });
  };

  const addTier = () => {
    if (tiers.length >= 6) return;
    const last = tiers[tiers.length - 1];
    const nextMax = last ? Math.round((last.maxKm + 5) * 10) / 10 : 3;
    const nextFee = last ? Math.round((last.fee + 20) * 100) / 100 : 20;
    setTiers([
      ...tiers,
      {
        maxKm: nextMax,
        fee: nextFee,
        label: `Zone ${tiers.length + 1}`,
      },
    ]);
    if (nextMax > maxDistanceKm) {
      setMaxDistanceKm(nextMax);
    }
  };

  const removeTier = (idx: number) => {
    if (tiers.length <= 1) return;
    setTiers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/admin/delivery-pricing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(callerRegion ? { region: callerRegion } : {}),
          city: selectedCityKey,
          currencyCode: currencyCode.trim().toUpperCase(),
          currencySymbol: currencySymbol.trim(),
          timezone: timezone.trim() || 'UTC',
          serviceFeeRate: Math.max(0, Math.min(0.3, Math.round(serviceFeePct * 100) / 10000)),
          taxRate: Math.max(0, Math.min(0.35, Math.round(taxPct * 100) / 10000)),
          minOrderFloor: Math.max(0, minOrderFloor),
          tiers,
          maxDistanceKm,
          outOfRangePolicy,
          overflowFee,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save pricing rule');
      setSuccessMsg(
        selectedCityKey
          ? `Saved distance delivery pricing override for ${selectedCityKey}.`
          : `Saved region default delivery pricing (${callerRegion || 'Your Region'}).`
      );
      await loadRules(selectedCityKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save pricing rule');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOverride = async (rule: PricingRuleRecord) => {
    if (!canEdit || !rule.city) return;
    if (
      !confirm(
        `Remove custom city override for ${rule.city}? It will inherit the ${rule.region} default schedule.`
      )
    ) {
      return;
    }
    setDeletingId(rule.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/delivery-pricing?id=${encodeURIComponent(rule.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete override');
      setSuccessMsg(`Removed city override for ${rule.city}.`);
      const nextKey = selectedCityKey === rule.city ? '' : selectedCityKey;
      setSelectedCityKey(nextKey);
      await loadRules(nextKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete override');
    } finally {
      setDeletingId(null);
    }
  };

  const simulatedQuote = useMemo(
    () =>
      resolveDeliveryFeeForDistance({
        distanceKm: simKm,
        deliveryType: 'DELIVERY',
        rule: {
          region: callerRegion || 'Your Region',
          city: selectedCityKey,
          currencyCode,
          currencySymbol,
          tiers,
          maxDistanceKm,
          outOfRangePolicy,
          overflowFee,
          isActive: true,
        },
      }),
    [
      simKm,
      callerRegion,
      selectedCityKey,
      currencyCode,
      currencySymbol,
      tiers,
      maxDistanceKm,
      outOfRangePolicy,
      overflowFee,
    ]
  );

  if (loading) {
    return (
      <div className="p-16 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Truck className="w-5 h-5 text-emerald-600" />
            Distance-Based Delivery Pricing &amp; Zones
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {canEdit
              ? `Customize distance zone labels, km radius boundaries, fees, currency, and commercial rates for ${callerRegion || 'your region'} or individual cities.`
              : 'View active regional and city distance-based delivery fee zones.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRules(selectedCityKey)}
          className="px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Pricing
        </button>
      </div>

      {!canEdit && (
        <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl text-xs text-indigo-900 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <strong>Read-Only Pricing Schedule:</strong> Distance zones, km thresholds, and regional
            currencies are configured by <strong>Tier-2 Regional Admins</strong> for their assigned
            country or region.
            {adminTier === 'GLOBAL'
              ? ' As Global Super Admin, you have full platform-wide visibility.'
              : ' Contact your Regional Admin to adjust delivery zones for your city.'}
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
        </div>
      )}

      {/* Tier-2 Regional Admin Editor */}
      {canEdit && (
        <div className="grid lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSave}
            className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5"
          >
            {/* Scope Selector: Region Default vs City Override */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Pricing Scope ({callerRegion || 'Assigned Region'})
                </label>
                <select
                  value={selectedCityKey}
                  onChange={(e) => handleScopeSwitch(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  <option value="">
                    🌐 Region Default — All cities in {callerRegion || 'Assigned Region'}
                  </option>
                  {effectiveCities.map((city) => (
                    <option key={city} value={city}>
                      📍 City Override — {city}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-500 mt-1">
                  City overrides take precedence over the region default for restaurants in that
                  city.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Regional Currency
                </label>
                <div className="flex gap-2">
                  <select
                    value={
                      CURRENCY_PRESETS.some((p) => p.code === currencyCode)
                        ? currencyCode
                        : 'CUSTOM'
                    }
                    onChange={(e) => {
                      if (e.target.value !== 'CUSTOM') {
                        handleCurrencyPresetChange(e.target.value);
                      }
                    }}
                    className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    {CURRENCY_PRESETS.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.symbol} — {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    maxLength={8}
                    aria-label="Currency symbol"
                    className="w-20 px-2.5 py-2.5 border border-gray-200 rounded-xl text-sm font-bold text-center"
                    placeholder="$"
                  />
                </div>
              </div>
            </div>

            {/* Regional Commercial Levers */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Regional Timezone (IANA)
                </label>
                <select
                  value={
                    COMMON_IANA_TIMEZONES.includes(timezone) ? timezone : COMMON_IANA_TIMEZONES[0]
                  }
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                >
                  {COMMON_IANA_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Service Fee (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={serviceFeePct}
                  onChange={(e) => setServiceFeePct(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Regional Tax / VAT (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={35}
                  step={0.5}
                  value={taxPct}
                  onChange={(e) => setTaxPct(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Min Order Floor ({currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={1}
                  value={minOrderFloor}
                  onChange={(e) => setMinOrderFloor(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            {!isStripeCardCurrencySupported(currencyCode) && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <strong>Cash-Only Currency Notice:</strong> Online card payments via Stripe are not
                available for <strong>{currencyCode}</strong>. Customers in this region will check
                out using Cash on Delivery / Pickup.
              </div>
            )}

            {/* Customizable Distance Zones */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-gray-900">
                    Customizable Delivery Distance Zones (Haversine km)
                  </h4>
                  <p className="text-xs text-gray-500">
                    Define each zone&apos;s custom name, maximum km radius (Zone 1 starts at 0 km),
                    and delivery fee. Each zone&apos;s max km must exceed the previous zone.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={tiers.length >= 6}
                  onClick={addTier}
                  className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold hover:bg-emerald-100 inline-flex items-center gap-1 disabled:opacity-40 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Zone
                </button>
              </div>

              <div className="space-y-2.5">
                {tiers.map((tier, idx) => {
                  const prevKm = idx === 0 ? 0 : tiers[idx - 1].maxKm;
                  const invalidBoundary = tier.maxKm <= prevKm;
                  return (
                    <div
                      key={idx}
                      className={`grid grid-cols-12 gap-2 items-center p-3 rounded-xl border ${
                        invalidBoundary
                          ? 'bg-red-50/70 border-red-300'
                          : 'bg-gray-50 border-gray-200'
                      }`}
                    >
                      <div className="col-span-12 sm:col-span-5">
                        <label className="flex items-center justify-between text-[10px] font-semibold uppercase text-gray-500 mb-0.5">
                          <span>Zone {idx + 1} Label</span>
                          <span className="font-mono text-emerald-700">
                            {prevKm}–{tier.maxKm} km
                          </span>
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.label}
                          placeholder={
                            idx === 0
                              ? 'e.g. Nearest Zone / Same Neighborhood'
                              : `e.g. Zone ${idx + 1}`
                          }
                          onChange={(e) => updateTier(idx, { label: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-3">
                        <label className="block text-[10px] font-semibold uppercase text-gray-500 mb-0.5">
                          Max Radius (km)
                        </label>
                        <input
                          type="number"
                          required
                          min={0.5}
                          max={200}
                          step={0.5}
                          value={tier.maxKm}
                          onChange={(e) =>
                            updateTier(idx, { maxKm: Number(e.target.value) || 0 })
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-3">
                        <label className="block text-[10px] font-semibold uppercase text-gray-500 mb-0.5">
                          Delivery Fee ({currencySymbol})
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          max={10000}
                          step={0.5}
                          value={tier.fee}
                          onChange={(e) => updateTier(idx, { fee: Number(e.target.value) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono font-bold"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end pt-4">
                        <button
                          type="button"
                          disabled={tiers.length <= 1}
                          onClick={() => removeTier(idx)}
                          aria-label={`Remove zone ${idx + 1}`}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {invalidBoundary && (
                        <p className="col-span-12 text-[11px] text-red-700 font-medium">
                          Zone {idx + 1} max radius must be strictly greater than {prevKm} km.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Out-of-Range Policy */}
            <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-gray-100">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Beyond Last Zone Policy
                </label>
                <select
                  value={outOfRangePolicy}
                  onChange={(e) => setOutOfRangePolicy(e.target.value as OutOfRangePolicy)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                >
                  <option value="SURCHARGE">Apply Extended Distance Fee</option>
                  <option value="BLOCK">Block Delivery Beyond Max km</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Max Delivery Radius (km)
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  step={0.5}
                  value={maxDistanceKm}
                  onChange={(e) => setMaxDistanceKm(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Extended / Overflow Fee ({currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={1}
                  value={overflowFee}
                  onChange={(e) => setOverflowFee(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-2 shadow-sm"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {selectedCityKey
                  ? `Save ${selectedCityKey} Override`
                  : 'Save Region Default'}
              </button>
            </div>
          </form>

          {/* Interactive Live Distance Simulator */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Live Fee Preview</h4>
                <p className="text-[11px] text-gray-500">Test any distance before saving</p>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1.5">
                <span className="text-gray-600">Simulated Distance</span>
                <span className="font-mono text-emerald-700">{simKm.toFixed(1)} km</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={Math.max(25, maxDistanceKm + 5)}
                step={0.5}
                value={simKm}
                onChange={(e) => setSimKm(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>

            <div
              className={`p-4 rounded-2xl border text-center space-y-1 ${
                simulatedQuote.outOfRange
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
                {simulatedQuote.tierLabel}
              </p>
              <p className="text-3xl font-extrabold">
                {simulatedQuote.outOfRange
                  ? 'Blocked'
                  : formatCurrencyAmount(simulatedQuote.fee, simulatedQuote.currencySymbol)}
              </p>
              <p className="text-[11px] opacity-80">
                {simulatedQuote.outOfRange
                  ? 'Customer prompted to switch to Pickup'
                  : `Applied automatically at checkout (${currencyCode})`}
              </p>
            </div>

            <div className="text-xs text-gray-500 space-y-1 pt-2 border-t border-gray-100">
              <p className="font-semibold text-gray-700">How customers are charged:</p>
              <p>
                • Self Pickup is always <strong>{formatCurrencyAmount(0, currencySymbol)}</strong>.
              </p>
              <p>
                • Delivery fee is calculated server-side via GPS Haversine distance between
                restaurant and customer address.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Active Rules Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold text-sm text-gray-900">
            Active Regional &amp; City Pricing Rules ({rules.length})
          </h4>
          {rules.length === 0 && (
            <span className="text-xs text-gray-500">
              Platform baseline active — customize your regional zones &amp; currency above
            </span>
          )}
        </div>

        {rules.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500 space-y-1">
            <Truck className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="font-semibold text-gray-800">
              No custom regional pricing rules saved yet — Platform Baseline Active
            </p>
            <p className="text-xs">
              Zone 1 (0–3 km): 20 · Zone 2 (3–7 km): 40 · Zone 3 (7–15 km): 60 · Extended (&gt;15
              km): 80
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-gray-50/70"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-full text-xs font-bold">
                      <Globe className="w-3 h-3" /> {rule.region}
                    </span>
                    {rule.city ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded-full text-xs font-bold">
                        <MapPin className="w-3 h-3" /> {rule.city} (Override)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full text-[11px] font-semibold">
                        Region Default
                      </span>
                    )}
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-mono font-bold">
                      {rule.currencyCode} ({rule.currencySymbol})
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {rule.tiers.map((t, i) => {
                      const prevKm = i === 0 ? 0 : rule.tiers[i - 1].maxKm;
                      return (
                        <span
                          key={i}
                          className="px-2.5 py-1 bg-gray-50 border border-gray-200 rounded-lg text-gray-700 font-medium"
                        >
                          <span className="text-gray-500">{t.label}</span> ({prevKm}–{t.maxKm} km):{' '}
                          <strong className="text-gray-900">
                            {formatCurrencyAmount(t.fee, rule.currencySymbol)}
                          </strong>
                        </span>
                      );
                    })}
                    <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 font-medium">
                      {rule.outOfRangePolicy === 'BLOCK'
                        ? `Block >${rule.maxDistanceKm} km`
                        : `Extended: ${formatCurrencyAmount(rule.overflowFee, rule.currencySymbol)}`}
                    </span>
                  </div>

                  {rule.updatedByAdmin && (
                    <p className="text-[11px] text-gray-400">
                      Updated by {rule.updatedByAdmin.name}
                      {rule.updatedAt ? ` · ${new Date(rule.updatedAt).toLocaleString()}` : ''}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleScopeSwitch(rule.city)}
                      className="px-3 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-semibold"
                    >
                      Edit
                    </button>
                    {rule.city && (
                      <button
                        type="button"
                        disabled={deletingId === rule.id}
                        onClick={() => void handleDeleteOverride(rule)}
                        className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove Override
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
