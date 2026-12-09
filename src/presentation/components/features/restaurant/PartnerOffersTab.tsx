'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Tag,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  Calendar,
  Percent,
  Check,
  X,
  AlertCircle,
} from 'lucide-react';

interface OfferItem {
  id: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  menuItemId: string | null;
  menuItem?: { id: string; name: string; price: number } | null;
}

interface SimpleMenuItem {
  id: string;
  name: string;
  price: number;
}

interface PartnerOffersTabProps {
  restaurantId?: string;
  menuItems?: SimpleMenuItem[];
}

function toDatetimeLocal(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function PartnerOffersTab({ restaurantId, menuItems = [] }: PartnerOffersTabProps) {
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OfferItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [discountPercentage, setDiscountPercentage] = useState('20');
  const [menuItemId, setMenuItemId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  const loadOffers = useCallback(async () => {
    try {
      const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
      const res = await fetch(`/api/restaurant/offers${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch offers');
      setOffers(data.offers || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load offers');
    } finally {
      setIsLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
        const res = await fetch(`/api/restaurant/offers${qs}`);
        const data = await res.json();
        if (!cancelled) {
          if (!res.ok) setError(data.error || 'Failed to fetch offers');
          else setOffers(data.offers || []);
        }
      } catch {
        if (!cancelled) setError('Failed to load offers');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setDiscountPercentage('20');
    setMenuItemId('');
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 86400000);
    setStartDate(toDatetimeLocal(now.toISOString()));
    setEndDate(toDatetimeLocal(nextWeek.toISOString()));
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (offer: OfferItem) => {
    setEditing(offer);
    setTitle(offer.title);
    setDescription(offer.description || '');
    setDiscountPercentage(String(offer.discountPercentage));
    setMenuItemId(offer.menuItemId || '');
    setStartDate(toDatetimeLocal(offer.startDate));
    setEndDate(toDatetimeLocal(offer.endDate));
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurantId) return;
    setIsSaving(true);
    setError(null);
    try {
      const payload = {
        ...(editing ? { id: editing.id } : { restaurantId }),
        title: title.trim(),
        description: description.trim() || null,
        discountPercentage: Number(discountPercentage),
        menuItemId: menuItemId || null,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
      };
      const res = await fetch('/api/restaurant/offers', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save offer');
      setModalOpen(false);
      await loadOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save offer');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (offer: OfferItem) => {
    setBusyId(offer.id);
    try {
      const res = await fetch('/api/restaurant/offers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: offer.id, isActive: !offer.isActive }),
      });
      if (res.ok) {
        setOffers((prev) =>
          prev.map((o) => (o.id === offer.id ? { ...o, isActive: !o.isActive } : o))
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (offerId: string) => {
    if (!confirm('Delete this promotional offer?')) return;
    setBusyId(offerId);
    try {
      const res = await fetch(`/api/restaurant/offers?id=${encodeURIComponent(offerId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setOffers((prev) => prev.filter((o) => o.id !== offerId));
      }
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Promotional Offers</h2>
          <p className="text-sm text-gray-500">
            Create featured store-wide or item-specific discounts displayed on the homepage
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-xl font-semibold text-sm hover:from-orange-600 hover:to-red-600"
        >
          <Plus className="w-4 h-4" />
          New Promotion
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {offers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
          <Tag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-bold text-gray-900 mb-1">No active promotions</h3>
          <p className="text-sm text-gray-500 mb-4">
            Boost orders during slow hours with limited-time promotional deals.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 bg-orange-500 text-white rounded-xl text-sm font-semibold hover:bg-orange-600"
          >
            Create First Offer
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {offers.map((offer) => {
            const ended = nowMs > 0 && new Date(offer.endDate).getTime() < nowMs;
            return (
              <div
                key={offer.id}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-bold">
                      <Percent className="w-3.5 h-3.5" />
                      {offer.discountPercentage}% OFF
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        ended
                          ? 'bg-red-100 text-red-700'
                          : offer.isActive
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {ended ? 'Expired' : offer.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900">{offer.title}</h3>
                  {offer.description && (
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">{offer.description}</p>
                  )}
                  {offer.menuItem && (
                    <p className="text-xs text-orange-600 font-medium mt-2">
                      Applies to: {offer.menuItem.name} (₺{offer.menuItem.price.toFixed(2)})
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(offer.startDate).toLocaleDateString()} –{' '}
                    {new Date(offer.endDate).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    disabled={busyId === offer.id}
                    onClick={() => handleToggle(offer)}
                    className="flex-1 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {offer.isActive ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(offer)}
                    aria-label="Edit offer"
                    className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === offer.id}
                    onClick={() => handleDelete(offer.id)}
                    aria-label="Delete offer"
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-bold text-lg text-gray-900">
                {editing ? 'Edit Promotion' : 'Create Promotion'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Offer Title *</label>
                <input
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Weekend Family Feast 25% Off"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Details shown to customers..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Discount (%) *
                  </label>
                  <input
                    type="number"
                    required
                    min={5}
                    max={90}
                    value={discountPercentage}
                    onChange={(e) => setDiscountPercentage(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Target Menu Item
                  </label>
                  <select
                    value={menuItemId}
                    onChange={(e) => setMenuItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  >
                    <option value="">Store-wide offer</option>
                    {menuItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Starts *</label>
                  <input
                    type="datetime-local"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Ends *</label>
                  <input
                    type="datetime-local"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 py-2.5 bg-orange-500 text-white rounded-xl text-sm font-semibold hover:bg-orange-600 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {editing ? 'Save Changes' : 'Create Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
