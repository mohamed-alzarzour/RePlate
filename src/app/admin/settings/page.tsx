// Global Super Admin Platform System Settings & Targeted Broadcast Studio
'use client';

import { useState, useEffect } from 'react';
import {
  Settings,
  Megaphone,
  Save,
  Send,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Lock,
} from 'lucide-react';

interface PlatformSettingsState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  checkoutEnabled: boolean;
  registrationsEnabled: boolean;
  supportEmail: string;
  supportPhone: string;
  defaultServiceFeeRate: number;
  defaultTaxRate: number;
  defaultCommissionRate: number;
}

const AUDIENCE_OPTIONS = [
  { value: 'ALL_ADMINS', label: 'All Administrators (Global, Regional & City)' },
  { value: 'REGIONAL_ADMINS', label: 'Regional Admins Only (Tier 2)' },
  { value: 'CITY_ADMINS', label: 'City Admins Only (Tier 3)' },
  { value: 'RESTAURANT_OWNERS', label: 'Restaurant Partners' },
  { value: 'COURIERS', label: 'Active Couriers' },
  { value: 'ALL_CUSTOMERS', label: 'All Customers' },
  { value: 'REGION_OR_CITY', label: 'Everyone in a Specific City or Country/Region' },
] as const;

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [settings, setSettings] = useState<PlatformSettingsState>({
    maintenanceMode: false,
    maintenanceMessage: 'RePlate is undergoing scheduled maintenance. Please check back shortly.',
    checkoutEnabled: true,
    registrationsEnabled: true,
    supportEmail: 'support@replate.com',
    supportPhone: '',
    defaultServiceFeeRate: 0.05,
    defaultTaxRate: 0.08,
    defaultCommissionRate: 0.15,
  });

  const [saving, setSaving] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [broadcast, setBroadcast] = useState({
    audience: 'ALL_ADMINS',
    targetCityOrRegion: '',
    title: '',
    message: '',
    url: '',
  });
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/settings', { cache: 'no-store' })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return;
        if (ok && data.settings) {
          setSettings(data.settings);
          setCanEdit(Boolean(data.canEdit));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setSettingsFeedback(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save platform settings');
      setSettings(data.settings);
      setSettingsFeedback({
        type: 'success',
        text: 'Global platform settings saved and recorded in Audit Logs.',
      });
    } catch (err) {
      setSettingsFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save settings',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSendingBroadcast(true);
    setBroadcastFeedback(null);
    try {
      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audience: broadcast.audience,
          targetCityOrRegion: broadcast.targetCityOrRegion.trim() || undefined,
          title: broadcast.title.trim(),
          message: broadcast.message.trim(),
          url: broadcast.url.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send broadcast');
      setBroadcastFeedback({
        type: 'success',
        text: data.message || `Broadcast sent to ${data.recipientCount} users.`,
      });
      setBroadcast((prev) => ({ ...prev, title: '', message: '', url: '' }));
    } catch (err) {
      setBroadcastFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to send broadcast',
      });
    } finally {
      setSendingBroadcast(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 max-w-5xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-purple-600" />
          Global Platform Settings &amp; Broadcasts
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Control platform-wide emergency switches, fallback fee policy, public appeal contact, and targeted notifications.
        </p>
      </div>

      {!canEdit && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Only <strong>Global Super Administrators</strong> can modify global platform switches or send platform-wide broadcasts.
          </span>
        </div>
      )}

      {/* Platform Controls Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="font-bold text-gray-900 text-base">Emergency Switches &amp; Global Defaults</h3>
            <p className="text-xs text-gray-500">Changes take effect immediately across checkout and signup.</p>
          </div>
          {settings.maintenanceMode && (
            <span className="px-2.5 py-1 bg-red-100 text-red-700 rounded-full text-xs font-bold inline-flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" /> Maintenance Active
            </span>
          )}
        </div>

        {settingsFeedback && (
          <div
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
              settingsFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {settingsFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {settingsFeedback.text}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={settings.maintenanceMode}
              onChange={(e) => setSettings((p) => ({ ...p, maintenanceMode: e.target.checked }))}
              className="mt-1 rounded border-gray-300 text-red-600 focus:ring-red-500"
            />
            <div>
              <p className="font-semibold text-sm text-gray-900">Maintenance Mode</p>
              <p className="text-xs text-gray-500">Pauses checkout &amp; new signups platform-wide.</p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={settings.checkoutEnabled}
              onChange={(e) => setSettings((p) => ({ ...p, checkoutEnabled: e.target.checked }))}
              className="mt-1 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
            />
            <div>
              <p className="font-semibold text-sm text-gray-900">Checkout Enabled</p>
              <p className="text-xs text-gray-500">Uncheck to temporarily halt new orders (503).</p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={settings.registrationsEnabled}
              onChange={(e) =>
                setSettings((p) => ({ ...p, registrationsEnabled: e.target.checked }))
              }
              className="mt-1 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
            />
            <div>
              <p className="font-semibold text-sm text-gray-900">Registrations Enabled</p>
              <p className="text-xs text-gray-500">Allow new customer, partner &amp; courier signups.</p>
            </div>
          </label>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
            Maintenance Banner / Checkout Pause Message
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={settings.maintenanceMessage}
            onChange={(e) => setSettings((p) => ({ ...p, maintenanceMessage: e.target.value }))}
            className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Public Suspension Appeal / Support Email
            </label>
            <input
              type="email"
              disabled={!canEdit}
              value={settings.supportEmail}
              onChange={(e) => setSettings((p) => ({ ...p, supportEmail: e.target.value }))}
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Public Support Phone (Optional)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={settings.supportPhone}
              onChange={(e) => setSettings((p) => ({ ...p, supportPhone: e.target.value }))}
              placeholder="+90 ..."
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Default Service Fee (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="50"
              disabled={!canEdit}
              value={Math.round(settings.defaultServiceFeeRate * 1000) / 10}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  defaultServiceFeeRate: Math.max(0, Number(e.target.value) / 100),
                }))
              }
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Default Tax Rate (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="50"
              disabled={!canEdit}
              value={Math.round(settings.defaultTaxRate * 1000) / 10}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  defaultTaxRate: Math.max(0, Number(e.target.value) / 100),
                }))
              }
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Default Commission (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="60"
              disabled={!canEdit}
              value={Math.round(settings.defaultCommissionRate * 1000) / 10}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  defaultCommissionRate: Math.max(0, Number(e.target.value) / 100),
                }))
              }
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
            />
          </div>
        </div>

        {canEdit && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-purple-600 text-white rounded-xl text-sm font-bold hover:bg-purple-700 disabled:opacity-50 inline-flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Global Settings
            </button>
          </div>
        )}
      </form>

      {/* Targeted Platform Broadcast Studio */}
      {canEdit && (
        <form
          onSubmit={handleSendBroadcast}
          className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4"
        >
          <div className="border-b border-gray-100 pb-3 flex items-center gap-2.5">
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-base">Targeted Platform Broadcast</h3>
              <p className="text-xs text-gray-500">
                Deliver in-app SYSTEM notifications to admins, partners, couriers, or an entire city/region.
              </p>
            </div>
          </div>

          {broadcastFeedback && (
            <div
              className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                broadcastFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {broadcastFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              {broadcastFeedback.text}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                Target Audience
              </label>
              <select
                value={broadcast.audience}
                onChange={(e) => setBroadcast((p) => ({ ...p, audience: e.target.value }))}
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm bg-white"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                City or Country/Region Filter{' '}
                {broadcast.audience === 'REGION_OR_CITY' ? '(Required)' : '(Optional)'}
              </label>
              <input
                type="text"
                required={broadcast.audience === 'REGION_OR_CITY'}
                value={broadcast.targetCityOrRegion}
                onChange={(e) => setBroadcast((p) => ({ ...p, targetCityOrRegion: e.target.value }))}
                placeholder="e.g. Turkey, Germany, Karabük, Tunis..."
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                Announcement Title
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={broadcast.title}
                onChange={(e) => setBroadcast((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Nightly Rescue Policy Update"
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                Optional Link (Relative)
              </label>
              <input
                type="text"
                value={broadcast.url}
                onChange={(e) => setBroadcast((p) => ({ ...p, url: e.target.value }))}
                placeholder="/admin or /rescue"
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Message Body
            </label>
            <textarea
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              value={broadcast.message}
              onChange={(e) => setBroadcast((p) => ({ ...p, message: e.target.value }))}
              placeholder="Write the announcement message..."
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-2"
            >
              {sendingBroadcast ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Send Targeted Broadcast
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
