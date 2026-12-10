// Admin Marketing Page - Full Coupons CRUD (Create, Edit, Toggle, Delete) + Promotional Offers CRUD
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Ticket,
  Tag,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  AlertCircle,
  Check,
  X,
  Percent,
  Calendar,
  Lock,
} from 'lucide-react';
import { formatMoney } from '@/lib/currency';

interface Coupon {
  id: string;
  code: string;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  expirationDate: string;
  usageLimit: number | null;
  maxUsesPerUser: number;
  usedCount: number;
  minOrderAmount: number | null;
  region?: string | null;
  currency?: string | null;
  isActive: boolean;
}

interface AdminOffer {
  id: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  region?: string | null;
  restaurantId: string | null;
  restaurant?: { id: string; name: string; city: string } | null;
}

interface SimpleRestaurant {
  id: string;
  name: string;
  city: string;
}

function toDatetimeLocal(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function AdminMarketingPage() {
  const [section, setSection] = useState<'coupons' | 'offers'>('coupons');
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [offers, setOffers] = useState<AdminOffer[]>([]);
  const [restaurants, setRestaurants] = useState<SimpleRestaurant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [callerRegion, setCallerRegion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Coupon modal
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'PERCENT' as 'PERCENT' | 'FIXED',
    value: '',
    expirationDate: '',
    usageLimit: '',
    maxUsesPerUser: '1',
    minOrderAmount: '',
  });

  // Offer modal
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<AdminOffer | null>(null);
  const [offerForm, setOfferForm] = useState({
    restaurantId: '',
    title: '',
    description: '',
    discountPercentage: '20',
    startDate: '',
    endDate: '',
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [cRes, oRes] = await Promise.all([
        fetch('/api/admin/coupons'),
        fetch('/api/admin/offers'),
      ]);
      const [cData, oData] = await Promise.all([cRes.json(), oRes.json()]);
      if (cRes.ok) {
        setCoupons(cData.coupons || []);
        setCanEdit(Boolean(cData.canEdit));
        setAdminTier(cData.adminTier || 'CITY');
        setCallerRegion(cData.callerRegion ?? null);
      }
      if (oRes.ok) {
        setOffers(oData.offers || []);
        setRestaurants(oData.restaurants || []);
      }
      setError(null);
    } catch {
      setError('Failed to load marketing data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cRes, oRes] = await Promise.all([
          fetch('/api/admin/coupons'),
          fetch('/api/admin/offers'),
        ]);
        const [cData, oData] = await Promise.all([cRes.json(), oRes.json()]);
        if (cancelled) return;
        if (cRes.ok) {
          setCoupons(cData.coupons || []);
          setCanEdit(Boolean(cData.canEdit));
          setAdminTier(cData.adminTier || 'CITY');
          setCallerRegion(cData.callerRegion ?? null);
        }
        if (oRes.ok) {
          setOffers(oData.offers || []);
          setRestaurants(oData.restaurants || []);
        }
      } catch {
        if (!cancelled) setError('Failed to load marketing data');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openCreateCoupon = () => {
    setEditingCoupon(null);
    setFormError(null);
    const nextMonth = new Date(Date.now() + 30 * 86400000);
    setCouponForm({
      code: '',
      discountType: 'PERCENT',
      value: '20',
      expirationDate: toDatetimeLocal(nextMonth.toISOString()),
      usageLimit: '',
      maxUsesPerUser: '1',
      minOrderAmount: '',
    });
    setCouponModalOpen(true);
  };

  const openEditCoupon = (c: Coupon) => {
    setEditingCoupon(c);
    setFormError(null);
    setCouponForm({
      code: c.code,
      discountType: c.discountType,
      value: String(c.value),
      expirationDate: toDatetimeLocal(c.expirationDate),
      usageLimit: c.usageLimit ? String(c.usageLimit) : '',
      maxUsesPerUser: String(c.maxUsesPerUser || 1),
      minOrderAmount: c.minOrderAmount ? String(c.minOrderAmount) : '',
    });
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    try {
      const payload = editingCoupon
        ? {
            id: editingCoupon.id,
            discountType: couponForm.discountType,
            value: Number(couponForm.value),
            expirationDate: new Date(couponForm.expirationDate).toISOString(),
            usageLimit: couponForm.usageLimit ? Number(couponForm.usageLimit) : null,
            maxUsesPerUser: Number(couponForm.maxUsesPerUser) || 1,
            minOrderAmount: couponForm.minOrderAmount ? Number(couponForm.minOrderAmount) : null,
          }
        : {
            code: couponForm.code.toUpperCase(),
            discountType: couponForm.discountType,
            value: Number(couponForm.value),
            expirationDate: new Date(couponForm.expirationDate).toISOString(),
            usageLimit: couponForm.usageLimit ? Number(couponForm.usageLimit) : null,
            maxUsesPerUser: Number(couponForm.maxUsesPerUser) || 1,
            minOrderAmount: couponForm.minOrderAmount ? Number(couponForm.minOrderAmount) : null,
            isActive: true,
          };

      const res = await fetch('/api/admin/coupons', {
        method: editingCoupon ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save coupon');
      setCouponModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save coupon');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleCouponActive = async (c: Coupon) => {
    setBusyId(c.id);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
      });
      if (res.ok) {
        setCoupons((prev) =>
          prev.map((row) => (row.id === c.id ? { ...row, isActive: !c.isActive } : row))
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const deleteCoupon = async (id: string) => {
    if (!confirm('Delete this coupon permanently?')) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) setCoupons((prev) => prev.filter((c) => c.id !== id));
    } finally {
      setBusyId(null);
    }
  };

  const openCreateOffer = () => {
    setEditingOffer(null);
    setFormError(null);
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 86400000);
    setOfferForm({
      restaurantId: '',
      title: '',
      description: '',
      discountPercentage: '25',
      startDate: toDatetimeLocal(now.toISOString()),
      endDate: toDatetimeLocal(nextWeek.toISOString()),
    });
    setOfferModalOpen(true);
  };

  const openEditOffer = (o: AdminOffer) => {
    setEditingOffer(o);
    setFormError(null);
    setOfferForm({
      restaurantId: o.restaurantId || '',
      title: o.title,
      description: o.description || '',
      discountPercentage: String(o.discountPercentage),
      startDate: toDatetimeLocal(o.startDate),
      endDate: toDatetimeLocal(o.endDate),
    });
    setOfferModalOpen(true);
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    try {
      const payload = {
        ...(editingOffer ? { id: editingOffer.id } : { restaurantId: offerForm.restaurantId || null }),
        title: offerForm.title.trim(),
        description: offerForm.description.trim() || null,
        discountPercentage: Number(offerForm.discountPercentage),
        startDate: new Date(offerForm.startDate).toISOString(),
        endDate: new Date(offerForm.endDate).toISOString(),
      };
      const res = await fetch('/api/admin/offers', {
        method: editingOffer ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save offer');
      setOfferModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save offer');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleOfferActive = async (o: AdminOffer) => {
    setBusyId(o.id);
    try {
      const res = await fetch('/api/admin/offers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: o.id, isActive: !o.isActive }),
      });
      if (res.ok) {
        setOffers((prev) =>
          prev.map((row) => (row.id === o.id ? { ...row, isActive: !o.isActive } : row))
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const deleteOffer = async (id: string) => {
    if (!confirm('Remove this promotional offer?')) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/offers?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) setOffers((prev) => prev.filter((o) => o.id !== id));
    } finally {
      setBusyId(null);
    }
  };

  const isExpired = (iso: string) => nowMs > 0 && new Date(iso).getTime() < nowMs;

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Marketing &amp; Promotions</h2>
          <p className="text-sm text-gray-500">
            Manage platform coupon codes and moderate restaurant promotional campaigns
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-white border border-gray-200 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setSection('coupons')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 ${
                section === 'coupons' ? 'bg-gray-900 text-white' : 'text-gray-600'
              }`}
            >
              <Ticket className="w-4 h-4" /> Coupons ({coupons.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('offers')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 ${
                section === 'offers' ? 'bg-gray-900 text-white' : 'text-gray-600'
              }`}
            >
              <Tag className="w-4 h-4" /> Offers ({offers.length})
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={section === 'coupons' ? openCreateCoupon : openCreateOffer}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700"
            >
              <Plus className="w-4 h-4" />
              {section === 'coupons' ? 'New Coupon' : 'New Offer'}
            </button>
          )}
        </div>
      </div>

      {!isLoading && !canEdit && (
        <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl text-xs text-indigo-900 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <strong>Read-Only Oversight:</strong> Regional coupons and promotional campaigns are
            managed exclusively by <strong>Tier-2 Regional Admins</strong>.
            {adminTier === 'GLOBAL'
              ? ' As Global Super Admin, you have full platform-wide visibility.'
              : ' Contact your Regional Admin to launch or update promotions in your area.'}
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 text-green-600 animate-spin" />
        </div>
      ) : section === 'coupons' ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {coupons.length === 0 ? (
            <div className="text-center py-12 text-gray-500">No coupons created yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3 text-left">Code</th>
                    <th className="px-5 py-3 text-left">Discount</th>
                    <th className="px-5 py-3 text-left">Expires</th>
                    <th className="px-5 py-3 text-left">Usage</th>
                    <th className="px-5 py-3 text-left">Min Order</th>
                    <th className="px-5 py-3 text-left">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {coupons.map((coupon) => (
                    <tr key={coupon.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold bg-gray-100 px-2 py-1 rounded">
                            {coupon.code}
                          </span>
                          {coupon.region && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                              {coupon.region}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 font-semibold text-green-700">
                        {coupon.discountType === 'PERCENT'
                          ? `${coupon.value}%`
                          : formatMoney(coupon.value, coupon.currency || 'TRY')}
                      </td>
                      <td className="px-5 py-3 text-xs text-gray-600">
                        <span className={isExpired(coupon.expirationDate) ? 'text-red-600' : ''}>
                          {new Date(coupon.expirationDate).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-gray-600">
                        {coupon.usedCount} / {coupon.usageLimit ?? '∞'} (max {coupon.maxUsesPerUser}
                        /user)
                      </td>
                      <td className="px-5 py-3 text-gray-600">
                        {coupon.minOrderAmount
                          ? formatMoney(coupon.minOrderAmount, coupon.currency || 'TRY')
                          : '—'}
                      </td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          disabled={!canEdit || busyId === coupon.id}
                          onClick={() => canEdit && toggleCouponActive(coupon)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold disabled:opacity-60 ${
                            isExpired(coupon.expirationDate)
                              ? 'bg-red-100 text-red-700'
                              : coupon.isActive
                                ? 'bg-green-100 text-green-700'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {isExpired(coupon.expirationDate)
                            ? 'Expired'
                            : coupon.isActive
                              ? 'Active'
                              : 'Paused'}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditCoupon(coupon)}
                              aria-label="Edit coupon"
                              className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === coupon.id}
                              onClick={() => deleteCoupon(coupon.id)}
                              aria-label="Delete coupon"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {offers.length === 0 ? (
            <div className="text-center py-12 text-gray-500">No promotional offers found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3 text-left">Offer</th>
                    <th className="px-5 py-3 text-left">Scope</th>
                    <th className="px-5 py-3 text-left">Discount</th>
                    <th className="px-5 py-3 text-left">Window</th>
                    <th className="px-5 py-3 text-left">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {offers.map((offer) => (
                    <tr key={offer.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-gray-900">{offer.title}</p>
                        {offer.description && (
                          <p className="text-xs text-gray-500 line-clamp-1">{offer.description}</p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-xs text-gray-600">
                        {offer.restaurant
                          ? `${offer.restaurant.name} (${offer.restaurant.city})`
                          : offer.region
                            ? `Region-Wide (${offer.region})`
                            : 'Platform-Wide'}
                      </td>
                      <td className="px-5 py-3 font-bold text-orange-600">
                        <span className="inline-flex items-center gap-0.5">
                          <Percent className="w-3.5 h-3.5" />
                          {offer.discountPercentage}%
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(offer.startDate).toLocaleDateString()} –{' '}
                          {new Date(offer.endDate).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          disabled={!canEdit || busyId === offer.id}
                          onClick={() => canEdit && toggleOfferActive(offer)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold disabled:opacity-60 ${
                            isExpired(offer.endDate)
                              ? 'bg-red-100 text-red-700'
                              : offer.isActive
                                ? 'bg-green-100 text-green-700'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {isExpired(offer.endDate)
                            ? 'Expired'
                            : offer.isActive
                              ? 'Active'
                              : 'Paused'}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditOffer(offer)}
                              aria-label="Edit offer"
                              className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === offer.id}
                              onClick={() => deleteOffer(offer.id)}
                              aria-label="Delete offer"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      {couponModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">
                {editingCoupon ? `Edit Coupon ${editingCoupon.code}` : 'Create Coupon'}
              </h3>
              <button type="button" onClick={() => setCouponModalOpen(false)}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            {formError && (
              <div className="mb-3 p-3 bg-red-50 text-red-700 rounded-xl text-xs">{formError}</div>
            )}
            <form onSubmit={handleSaveCoupon} className="space-y-3.5 text-sm">
              {!editingCoupon && (
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Code *</label>
                  <input
                    required
                    value={couponForm.code}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })
                    }
                    placeholder="RESCUE25"
                    className="w-full px-3 py-2 border rounded-xl font-mono"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Type</label>
                  <select
                    value={couponForm.discountType}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        discountType: e.target.value as 'PERCENT' | 'FIXED',
                      })
                    }
                    className="w-full px-3 py-2 border rounded-xl bg-white"
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FIXED">
                      Fixed Amount ({callerRegion ? `${callerRegion} currency` : 'Regional'})
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Value *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.5"
                    value={couponForm.value}
                    onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Expiration Date *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={couponForm.expirationDate}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, expirationDate: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-gray-700 mb-1">
                    Total Cap
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={couponForm.usageLimit}
                    onChange={(e) => setCouponForm({ ...couponForm, usageLimit: e.target.value })}
                    placeholder="∞"
                    className="w-full px-2.5 py-2 border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gray-700 mb-1">
                    Per User
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={couponForm.maxUsesPerUser}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, maxUsesPerUser: e.target.value })
                    }
                    className="w-full px-2.5 py-2 border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gray-700 mb-1">
                    Min Order ₺
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={couponForm.minOrderAmount}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, minOrderAmount: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-2.5 py-2 border rounded-xl text-xs"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCouponModalOpen(false)}
                  className="flex-1 py-2 border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 bg-green-600 text-white rounded-xl font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Offer Modal */}
      {offerModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">
                {editingOffer ? 'Edit Promotional Offer' : 'Create Promotional Offer'}
              </h3>
              <button type="button" onClick={() => setOfferModalOpen(false)}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            {formError && (
              <div className="mb-3 p-3 bg-red-50 text-red-700 rounded-xl text-xs">{formError}</div>
            )}
            <form onSubmit={handleSaveOffer} className="space-y-3.5 text-sm">
              {!editingOffer && (
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Target Restaurant (leave blank for Platform-Wide)
                  </label>
                  <select
                    value={offerForm.restaurantId}
                    onChange={(e) => setOfferForm({ ...offerForm, restaurantId: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl bg-white"
                  >
                    <option value="">Platform-Wide Banner Offer</option>
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.city})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Title *</label>
                <input
                  required
                  minLength={3}
                  value={offerForm.title}
                  onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
                  placeholder="Summer Karabük Food Festival"
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={offerForm.description}
                  onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Discount Percentage (%) *
                </label>
                <input
                  type="number"
                  required
                  min={5}
                  max={90}
                  value={offerForm.discountPercentage}
                  onChange={(e) =>
                    setOfferForm({ ...offerForm, discountPercentage: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Starts *</label>
                  <input
                    type="datetime-local"
                    required
                    value={offerForm.startDate}
                    onChange={(e) => setOfferForm({ ...offerForm, startDate: e.target.value })}
                    className="w-full px-2.5 py-2 border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Ends *</label>
                  <input
                    type="datetime-local"
                    required
                    value={offerForm.endDate}
                    onChange={(e) => setOfferForm({ ...offerForm, endDate: e.target.value })}
                    className="w-full px-2.5 py-2 border rounded-xl text-xs"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setOfferModalOpen(false)}
                  className="flex-1 py-2 border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 bg-green-600 text-white rounded-xl font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Save Offer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
