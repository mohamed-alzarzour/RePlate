// Tier-2 Regional Admin Direct Restaurant Creation & Direct Storefront/Menu Editing Modals
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Loader2,
  AlertCircle,
  Store,
  UtensilsCrossed,
  Plus,
  Trash2,
  Save,
  ShieldAlert,
  UserPlus,
  Link2,
} from 'lucide-react';
import { DualImageInput } from '@/presentation/components/common/DualImageInput';
import { COMMON_IANA_TIMEZONES } from '@/lib/world-countries';

const CUISINE_OPTIONS = [
  'TURKISH',
  'MEDITERRANEAN',
  'FAST_FOOD',
  'PIZZA',
  'BURGERS',
  'BAKERY',
  'SEAFOOD',
  'BBQ',
  'ITALIAN',
  'DESSERTS',
  'COFFEE',
  'VEGETARIAN',
  'VEGAN',
  'MIDDLE_EASTERN',
  'AMERICAN',
  'JAPANESE',
] as const;

interface CreateRestaurantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  allowedCities: string[];
  regionLabel?: string | null;
}

export function RegionalCreateRestaurantModal({
  isOpen,
  onClose,
  onCreated,
  allowedCities,
  regionLabel,
}: CreateRestaurantModalProps) {
  const [name, setName] = useState('');
  const [city, setCity] = useState(allowedCities[0] || '');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [priceRange, setPriceRange] = useState('₺₺');
  const [cuisine, setCuisine] = useState<string>('TURKISH');
  const [deliveryFee, setDeliveryFee] = useState('15');
  const [minimumOrderAmount, setMinimumOrderAmount] = useState('80');
  const [estimatedPrepTime, setEstimatedPrepTime] = useState('30');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [publishImmediately, setPublishImmediately] = useState(true);

  const [ownerMode, setOwnerMode] = useState<'existing' | 'new'>('existing');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/restaurants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim(),
          address: address.trim(),
          description: description.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          priceRange,
          cuisineTypes: [cuisine],
          deliveryFee: Number(deliveryFee),
          minimumOrderAmount: Number(minimumOrderAmount),
          estimatedPrepTime: Number(estimatedPrepTime),
          imageUrl,
          coverImage,
          publishImmediately,
          ownerMode,
          ownerEmail: ownerEmail.trim(),
          ...(ownerMode === 'new'
            ? {
                ownerName: ownerName.trim(),
                ownerPhone: ownerPhone.trim() || null,
                ownerPassword,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create restaurant');
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create restaurant');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-indigo-600" />
              Add Restaurant Directly (Tier-2 Regional)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Onboard a restaurant directly within {regionLabel || 'your region'} — owner is
              notified and action is audit-logged.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create restaurant modal"
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Restaurant Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Safranbolu Pide & Lahmacun"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                City (In Your Region) *
              </label>
              <input
                type="text"
                required
                list="regional-allowed-cities"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Select a city in your region"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
              <datalist id="regional-allowed-cities">
                {allowedCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Street Address *</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Cumhuriyet Cad. No:45"
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Description *</label>
            <textarea
              rows={2}
              required
              minLength={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of specialties and dining style..."
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Cuisine</label>
              <select
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
              >
                {CUISINE_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+90 370 555 0101"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Price Range</label>
              <select
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
              >
                <option value="₺">₺ (Budget)</option>
                <option value="₺₺">₺₺ (Moderate)</option>
                <option value="₺₺₺">₺₺₺ (Upscale)</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Delivery Fee (₺)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Min Order (₺)</label>
              <input
                type="number"
                min="0"
                step="5"
                value={minimumOrderAmount}
                onChange={(e) => setMinimumOrderAmount(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Prep Time (min)</label>
              <input
                type="number"
                min="5"
                max="180"
                value={estimatedPrepTime}
                onChange={(e) => setEstimatedPrepTime(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <DualImageInput
              endpoint="restaurantBanner"
              label="Storefront Logo (Optional)"
              value={imageUrl}
              onChange={setImageUrl}
            />
            <DualImageInput
              endpoint="restaurantBanner"
              label="Cover Banner (Optional)"
              value={coverImage}
              onChange={setCoverImage}
            />
          </div>

          {/* Partner Owner Assignment */}
          <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
            <p className="text-xs font-bold text-gray-800 uppercase">Restaurant Owner Account</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOwnerMode('existing')}
                className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  ownerMode === 'existing'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                    : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" /> Link Existing User Email
              </button>
              <button
                type="button"
                onClick={() => setOwnerMode('new')}
                className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  ownerMode === 'new'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                    : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> Create New Partner Owner
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Owner Email *</label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="partner@restaurant.com"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Public Contact Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Defaults to owner email"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                />
              </div>
            </div>

            {ownerMode === 'new' && (
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Owner Name *</label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Owner Phone</label>
                  <input
                    type="tel"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+90 555..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Temporary Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="StrongP@ss1"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(e) => setPublishImmediately(e.target.checked)}
              className="rounded border-gray-300 text-indigo-600 w-4 h-4"
            />
            Approve, verify, and publish restaurant live immediately
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Create Restaurant
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EditableMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
  isVisible: boolean;
}

interface DirectEditRestaurantModalProps {
  restaurantId: string | null;
  onClose: () => void;
  onUpdated: () => void;
  allowedCities: string[];
}

export function RegionalDirectEditRestaurantModal({
  restaurantId,
  onClose,
  onUpdated,
  allowedCities,
}: DirectEditRestaurantModalProps) {
  const [tab, setTab] = useState<'storefront' | 'menu'>('storefront');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Storefront fields
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('15');
  const [minimumOrderAmount, setMinimumOrderAmount] = useState('80');
  const [estimatedPrepTime, setEstimatedPrepTime] = useState('30');
  const [commissionRate, setCommissionRate] = useState('0.15');
  const [acceptsRescue, setAcceptsRescue] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [featuredRank, setFeaturedRank] = useState('0');
  const [timezone, setTimezone] = useState('Europe/Istanbul');
  const [currentOwnerEmail, setCurrentOwnerEmail] = useState('');
  const [transferOwnerEmail, setTransferOwnerEmail] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  // Menu items
  const [menuItems, setMenuItems] = useState<EditableMenuItem[]>([]);
  const [newDishName, setNewDishName] = useState('');
  const [newDishDesc, setNewDishDesc] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('');
  const [newDishCategory, setNewDishCategory] = useState('Main Course');
  const [menuBusy, setMenuBusy] = useState(false);

  const loadRestaurant = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load restaurant');
      const r = data.restaurant;
      setName(r.name || '');
      setCity(r.city || '');
      setAddress(r.address || '');
      setDescription(r.description || '');
      setPhone(r.phone || '');
      setEmail(r.email || '');
      setDeliveryFee(String(r.deliveryFee ?? 15));
      setMinimumOrderAmount(String(r.minimumOrderAmount ?? 80));
      setEstimatedPrepTime(String(r.estimatedPrepTime ?? 30));
      setCommissionRate(String(r.commissionRate ?? 0.15));
      setAcceptsRescue(Boolean(r.acceptsRescue));
      setIsActive(Boolean(r.isActive));
      setIsFeatured(Boolean(r.isFeatured));
      setFeaturedRank(String(r.featuredRank ?? 0));
      setTimezone(r.timezone || 'Europe/Istanbul');
      setCurrentOwnerEmail(r.owner?.email || '');
      setTransferOwnerEmail('');
      setImageUrl(r.imageUrl || null);
      setCoverImage(r.coverImage || null);
      setMenuItems(r.menuItems || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurant');
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load restaurant');
        const r = data.restaurant;
        setName(r.name || '');
        setCity(r.city || '');
        setAddress(r.address || '');
        setDescription(r.description || '');
        setPhone(r.phone || '');
        setEmail(r.email || '');
        setDeliveryFee(String(r.deliveryFee ?? 15));
        setMinimumOrderAmount(String(r.minimumOrderAmount ?? 80));
        setEstimatedPrepTime(String(r.estimatedPrepTime ?? 30));
        setCommissionRate(String(r.commissionRate ?? 0.15));
        setAcceptsRescue(Boolean(r.acceptsRescue));
        setIsActive(Boolean(r.isActive));
        setIsFeatured(Boolean(r.isFeatured));
        setFeaturedRank(String(r.featuredRank ?? 0));
        setTimezone(r.timezone || 'Europe/Istanbul');
        setCurrentOwnerEmail(r.owner?.email || '');
        setTransferOwnerEmail('');
        setImageUrl(r.imageUrl || null);
        setCoverImage(r.coverImage || null);
        setMenuItems(r.menuItems || []);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load restaurant');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  if (!restaurantId) return null;

  const handleSaveStorefront = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim(),
          address: address.trim(),
          description: description.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          deliveryFee: Number(deliveryFee),
          minimumOrderAmount: Number(minimumOrderAmount),
          estimatedPrepTime: Number(estimatedPrepTime),
          commissionRate: Number(commissionRate),
          acceptsRescue,
          isActive,
          isFeatured,
          featuredRank: Number(featuredRank) || 0,
          timezone,
          ...(transferOwnerEmail.trim() ? { ownerEmail: transferOwnerEmail.trim() } : {}),
          imageUrl,
          coverImage,
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save changes');
      setNotice(`Saved directly (${data.changesCount ?? 0} changes logged & owner notified).`);
      if (transferOwnerEmail.trim()) {
        setCurrentOwnerEmail(transferOwnerEmail.trim());
        setTransferOwnerEmail('');
      }
      setReason('');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMenuBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}/menu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newDishName.trim(),
          description: newDishDesc.trim() || newDishName.trim(),
          price: Number(newDishPrice),
          category: newDishCategory.trim() || 'Main Course',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add dish');
      setNewDishName('');
      setNewDishDesc('');
      setNewDishPrice('');
      await loadRestaurant();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add dish');
    } finally {
      setMenuBusy(false);
    }
  };

  const handleQuickEditDish = async (item: EditableMenuItem, updates: Partial<EditableMenuItem>) => {
    setMenuBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}/menu`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ menuItemId: item.id, ...updates }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update dish');
      await loadRestaurant();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update dish');
    } finally {
      setMenuBusy(false);
    }
  };

  const handleDeleteDish = async (item: EditableMenuItem) => {
    if (!confirm(`Remove "${item.name}" directly from this restaurant's menu?`)) return;
    setMenuBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/restaurants/${encodeURIComponent(restaurantId)}/menu?menuItemId=${encodeURIComponent(item.id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove dish');
      await loadRestaurant();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove dish');
    } finally {
      setMenuBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Direct Restaurant Override — {name}</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Tier-2 Regional Admin direct editing (applies immediately without partner approval).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close direct editor"
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Tab Bar */}
        <div className="px-5 pt-3 border-b border-gray-100 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('storefront')}
            className={`px-4 py-2 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'storefront'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Store className="w-4 h-4" /> Storefront &amp; Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`px-4 py-2 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'menu'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" /> Direct Menu Manager ({menuItems.length})
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0" />
            All direct edits notify the restaurant owner and record Before → After diffs in Audit
            Logs.
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold">
              {notice}
            </div>
          )}

          {loading ? (
            <div className="py-14 flex items-center justify-center text-gray-400">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>
          ) : tab === 'storefront' ? (
            <form onSubmit={handleSaveStorefront} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">City *</label>
                  <input
                    type="text"
                    required
                    list="regional-edit-cities"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                  <datalist id="regional-edit-cities">
                    {allowedCities.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Street Address *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Description *</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Delivery (₺)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Min Order (₺)</label>
                  <input
                    type="number"
                    min="0"
                    step="5"
                    value={minimumOrderAmount}
                    onChange={(e) => setMinimumOrderAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Prep (min)</label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={estimatedPrepTime}
                    onChange={(e) => setEstimatedPrepTime(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Commission</label>
                  <input
                    type="number"
                    min="0"
                    max="0.5"
                    step="0.01"
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <DualImageInput
                  endpoint="restaurantBanner"
                  label="Logo Image"
                  value={imageUrl}
                  onChange={setImageUrl}
                />
                <DualImageInput
                  endpoint="restaurantBanner"
                  label="Cover Banner"
                  value={coverImage}
                  onChange={setCoverImage}
                />
              </div>

              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-gray-300 text-indigo-600 w-4 h-4"
                  />
                  Restaurant Active
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={acceptsRescue}
                    onChange={(e) => setAcceptsRescue(e.target.checked)}
                    className="rounded border-gray-300 text-indigo-600 w-4 h-4"
                  />
                  Nightly Food Rescue Enabled
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="rounded border-gray-300 text-amber-600 w-4 h-4"
                  />
                  Featured Storefront
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Featured Priority Rank (0–1000)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={featuredRank}
                    onChange={(e) => setFeaturedRank(e.target.value)}
                    disabled={!isFeatured}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Store Timezone (IANA)
                  </label>
                  <select
                    value={COMMON_IANA_TIMEZONES.includes(timezone) ? timezone : COMMON_IANA_TIMEZONES[0]}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  >
                    {COMMON_IANA_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1.5">
                <label className="block text-xs font-bold text-amber-900">
                  Transfer Store Ownership (Optional)
                </label>
                <p className="text-[11px] text-amber-800">
                  Current owner: <strong>{currentOwnerEmail || 'Unknown'}</strong>. Enter another
                  active user&apos;s email to transfer ownership cleanly (audit-logged).
                </p>
                <input
                  type="email"
                  value={transferOwnerEmail}
                  onChange={(e) => setTransferOwnerEmail(e.target.value)}
                  placeholder="new.owner@example.com (leave blank to keep current owner)"
                  className="w-full px-3 py-2 border border-amber-200 bg-white rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Audit Reason / Note (Optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why are you making this direct edit? (Recorded in Audit Logs)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save Direct Changes
                </button>
              </div>
            </form>
          ) : (
            /* Direct Menu Manager Tab */
            <div className="space-y-4">
              <form
                onSubmit={handleAddMenuItem}
                className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3"
              >
                <p className="text-xs font-bold text-gray-800 uppercase">Add Menu Item Directly</p>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newDishName}
                    onChange={(e) => setNewDishName(e.target.value)}
                    placeholder="Dish name *"
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                  />
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.5"
                    value={newDishPrice}
                    onChange={(e) => setNewDishPrice(e.target.value)}
                    placeholder="Price (₺) *"
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                  />
                  <input
                    type="text"
                    value={newDishCategory}
                    onChange={(e) => setNewDishCategory(e.target.value)}
                    placeholder="Category (e.g. Main Course)"
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newDishDesc}
                    onChange={(e) => setNewDishDesc(e.target.value)}
                    placeholder="Short dish description..."
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                  />
                  <button
                    type="submit"
                    disabled={menuBusy}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Dish
                  </button>
                </div>
              </form>

              <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
                {menuItems.length === 0 ? (
                  <p className="p-6 text-center text-xs text-gray-500">No menu items yet.</p>
                ) : (
                  menuItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-gray-900">
                          {item.name}{' '}
                          <span className="text-xs font-normal text-gray-500">
                            ({item.category})
                          </span>
                        </p>
                        <p className="text-xs text-gray-500 truncate max-w-md">
                          {item.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={menuBusy}
                          onClick={() => {
                            const nextStr = prompt(`New price (₺) for "${item.name}":`, String(item.price));
                            if (nextStr === null) return;
                            const nextPrice = Number(nextStr);
                            if (Number.isFinite(nextPrice) && nextPrice > 0) {
                              void handleQuickEditDish(item, { price: nextPrice });
                            }
                          }}
                          className="px-2.5 py-1 bg-gray-100 text-gray-800 rounded-lg text-xs font-bold hover:bg-gray-200"
                        >
                          ₺{item.price.toFixed(2)} (Edit)
                        </button>
                        <button
                          type="button"
                          disabled={menuBusy}
                          onClick={() =>
                            void handleQuickEditDish(item, { isAvailable: !item.isAvailable })
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                            item.isAvailable
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.isAvailable ? 'Available' : 'Sold Out'}
                        </button>
                        <button
                          type="button"
                          disabled={menuBusy}
                          onClick={() => void handleDeleteDish(item)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
