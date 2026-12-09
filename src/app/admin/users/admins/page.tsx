'use client';

import { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  adminJurisdiction: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

const TURKISH_REGIONS = [
  'Karabük',
  'Safranbolu',
  'Istanbul',
  'Ankara',
  'Izmir',
  'Bursa',
  'Antalya',
  'Gaziantep',
  'Konya',
  'Adana',
];

export default function AdminManagementPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [isCurrentGlobalAdmin, setIsCurrentGlobalAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [customCity, setCustomCity] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit jurisdictions modal
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [editJurisdictions, setEditJurisdictions] = useState<string[]>([]);

  const fetchAdmins = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/manage-admins');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load admins');
      setAdmins(data.admins || []);
      setIsCurrentGlobalAdmin(Boolean(data.isCurrentGlobalAdmin));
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
        const res = await fetch('/api/admin/manage-admins');
        const data = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setAdmins(data.admins || []);
          setIsCurrentGlobalAdmin(Boolean(data.isCurrentGlobalAdmin));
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

  const toggleCity = (list: string[], setList: (v: string[]) => void, city: string) => {
    setList(list.includes(city) ? list.filter((c) => c !== city) : [...list, city]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch('/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          adminJurisdiction: jurisdictions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create admin');
      setCreateOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      setJurisdictions([]);
      await fetchAdmins();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create admin');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingAdmin) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch('/api/admin/manage-admins', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingAdmin.id,
          adminJurisdiction: editJurisdictions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update jurisdiction');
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

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2 text-gray-900">
            <Shield className="w-6 h-6 text-purple-600" />
            Regional &amp; Global Administrators
          </h2>
          <p className="text-sm text-gray-500">
            Assign city jurisdictions, deactivate compromised accounts, or revoke admin privileges
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
          className="px-4 py-2.5 bg-purple-600 text-white rounded-xl font-semibold text-sm hover:bg-purple-700 inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          New Admin
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3 text-left">Administrator</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left">Jurisdiction</th>
                <th className="px-5 py-3 text-left">Added</th>
                {isCurrentGlobalAdmin && <th className="px-5 py-3 text-right">Controls</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {admins.map((admin) => (
                <tr key={admin.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3.5">
                    <p className="font-bold text-gray-900">{admin.name}</p>
                    <p className="text-xs text-gray-500">{admin.email}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        admin.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {admin.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {admin.adminJurisdiction.length > 0 ? (
                        admin.adminJurisdiction.map((city) => (
                          <span
                            key={city}
                            className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs border border-blue-200 font-medium"
                          >
                            {city}
                          </span>
                        ))
                      ) : (
                        <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded text-xs border border-purple-200 font-semibold">
                          Global (All Regions)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-gray-500">
                    {new Date(admin.createdAt).toLocaleDateString()}
                  </td>
                  {isCurrentGlobalAdmin && (
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAdmin(admin);
                            setEditJurisdictions(admin.adminJurisdiction);
                            setFormError(null);
                          }}
                          className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                          title="Edit jurisdictions"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === admin.id}
                          onClick={() => handleToggleActive(admin)}
                          className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-lg"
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
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Revoke admin role"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Admin Modal */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-bold">Create Administrator</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4 text-sm">
              {formError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-xl text-xs">{formError}</div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Full Name *</label>
                  <input
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ayşe Yılmaz"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ayse@replate.tr"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Strong Password *
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower, number & symbol"
                  className="w-full px-3 py-2 border rounded-xl"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Must include uppercase, lowercase, digit, and special character (e.g., RePlate#2026).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">
                  Assigned Regions (leave empty for Global Admin)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {TURKISH_REGIONS.map((city) => {
                    const active = jurisdictions.includes(city);
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => toggleCity(jurisdictions, setJurisdictions, city)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                          active
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white text-gray-600 border-gray-200'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    placeholder="Add custom city..."
                    className="flex-1 px-3 py-1.5 border rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = customCity.trim();
                      if (trimmed && !jurisdictions.includes(trimmed)) {
                        setJurisdictions([...jurisdictions, trimmed]);
                        setCustomCity('');
                      }
                    }}
                    className="px-3 py-1.5 bg-gray-100 rounded-lg text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Create Administrator
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Jurisdictions Modal */}
      {editingAdmin && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900">
                Edit Scope: {editingAdmin.name}
              </h3>
              <button type="button" onClick={() => setEditingAdmin(null)}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            {formError && (
              <div className="p-2.5 bg-red-50 text-red-700 rounded-xl text-xs">{formError}</div>
            )}
            <p className="text-xs text-gray-500">
              Select regional cities or clear all selections to grant Global Admin access.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TURKISH_REGIONS.map((city) => {
                const active = editJurisdictions.includes(city);
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => toggleCity(editJurisdictions, setEditJurisdictions, city)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                      active
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-white text-gray-600 border-gray-200'
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditJurisdictions([])}
                className="px-3 py-2 text-xs text-purple-700 bg-purple-50 rounded-xl font-semibold"
              >
                Set Global
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={submitting}
                className="flex-1 py-2 bg-purple-600 text-white rounded-xl text-sm font-semibold hover:bg-purple-700"
              >
                {submitting ? 'Saving...' : 'Save Jurisdiction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
