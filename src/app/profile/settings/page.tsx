// Profile Settings Page - Edit user details
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { 
  User, 
  Mail, 
  Phone, 
  Camera, 
  Save, 
  Loader2, 
  Bell,
  Shield,
  ChevronLeft,
  Check,
  AlertCircle,
  Calendar,
  BellRing,
  BellOff,
  Palette,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useSession, signOut } from 'next-auth/react';
import { useNotificationPermission } from '@/presentation/hooks/useNotificationPermission';
import { PhoneVerificationCard } from '@/presentation/components/features/auth/PhoneVerificationCard';
import { DualImageInput } from '@/presentation/components/common/DualImageInput';
import { ThemeSelectorCards } from '@/presentation/components/common/ThemeProvider';
import { useAddressStore } from '@/presentation/stores/addressStore';

export default function ProfileSettingsPage() {
  const router = useRouter();
  const { data: session, update: updateSession } = useSession();
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    image: '',
    birthDate: '',
  });
  const [notifications, setNotifications] = useState({
    orderUpdates: true,
    rescueDeals: true,
    promotions: false,
    newsletter: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [successMessage, setSuccessMessage] = useState('Profile updated successfully!');
  const [errorMessage, setErrorMessage] = useState('');
  const [emailVerified, setEmailVerified] = useState<boolean>(true);
  const [phoneVerified, setPhoneVerified] = useState<boolean>(true);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Push notification permission
  const { 
    permission: pushPermission, 
    isLoading: isPushLoading, 
    error: pushError,
    requestPermission: requestPushPermission,
    isSupported: isPushSupported,
  } = useNotificationPermission();

  const isFirebasePushConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY
  );

  // Load user data & persisted notification preferences from API
  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const response = await fetch('/api/user/profile', { cache: 'no-store' });
        if (response.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname);
          router.replace(`/login?callbackUrl=${returnUrl}`);
          return;
        }
        if (response.ok && active) {
          const data = await response.json();
          if (data.user) {
            setFormData({
              name: data.user.name || '',
              email: data.user.email || '',
              phone: data.user.phone || '',
              image: data.user.image || data.user.avatar || '',
              birthDate: data.user.birthDate
                ? new Date(data.user.birthDate).toISOString().split('T')[0]
                : '',
            });
            setEmailVerified(Boolean(data.user.emailVerified));
            setPhoneVerified(Boolean(data.user.phoneVerified));
            setPendingEmail(data.user.pendingEmail ?? null);
            if (data.user.notificationPreferences) {
              setNotifications((prev) => ({
                ...prev,
                ...data.user.notificationPreferences,
              }));
            }
          }
        }
      } catch (error) {
        console.error('Failed to load profile:', error);
      } finally {
        if (active) setIsLoadingProfile(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveStatus('idle');
    setErrorMessage('');

    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name.trim() || undefined,
          email: formData.email.trim() || undefined,
          phone: formData.phone?.trim() || null,
          image: formData.image?.trim() || null,
          birthDate: formData.birthDate || null,
          notificationPreferences: notifications,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update profile');
      }

      if (data.user && typeof data.user.phoneVerified === 'boolean') {
        setPhoneVerified(data.user.phoneVerified);
      }

      if (data.pendingEmailChange) {
        setPendingEmail(data.user?.pendingEmail || formData.email.trim());
        setFormData((prev) => ({ ...prev, email: data.user?.email || prev.email }));
        setSuccessMessage(
          data.message ||
            'Profile saved. Verification email sent to your new address — your current email stays active until confirmed.'
        );
      } else {
        setSuccessMessage(data.message || 'Profile updated successfully!');
      }

      // Update session JWT & refresh server-rendered Navbar avatar/name (never overwrite email with unverified pending email)
      await updateSession({
        ...session,
        user: {
          ...session?.user,
          name: formData.name.trim(),
          email: data.user?.email || session?.user?.email,
          image: formData.image.trim() || null,
        },
      });
      router.refresh();

      setSaveStatus('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => setSaveStatus('idle'), 5000);
    } catch (error) {
      console.error('Profile update error:', error);
      setSaveStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoadingProfile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-green-500 mx-auto mb-4" />
          <p className="text-gray-500">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Link href="/profile" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <ChevronLeft className="w-5 h-5 text-gray-600" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Account Settings</h1>
              <p className="text-sm text-gray-500">Manage your profile and preferences</p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Success/Error Alert */}
        {saveStatus !== 'idle' && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${
              saveStatus === 'success' 
                ? 'bg-green-50 text-green-700 border border-green-200' 
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {saveStatus === 'success' ? (
              <>
                <Check className="w-5 h-5 shrink-0" />
                <span>{successMessage}</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{errorMessage}</span>
              </>
            )}
          </motion.div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Profile Picture */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Camera className="w-5 h-5 text-green-500" />
              Profile Picture
            </h3>

            <div className="flex flex-col sm:flex-row items-start gap-6">
              {/* Circular Avatar Preview */}
              <div className="relative shrink-0">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-white text-2xl font-bold overflow-hidden border-2 border-green-100 shadow-sm">
                  {formData.image ? (
                    <Image
                      src={formData.image}
                      alt="Profile"
                      width={96}
                      height={96}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                      unoptimized
                    />
                  ) : (
                    formData.name
                      ?.split(' ')
                      .map((n) => n[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2) || 'U'
                  )}
                </div>
              </div>

              {/* Dual Upload (File via UploadThing OR Direct URL) */}
              <div className="flex-1 w-full">
                <DualImageInput
                  endpoint="profilePicture"
                  label=""
                  value={formData.image || null}
                  onChange={(url) => setFormData((prev) => ({ ...prev, image: url || '' }))}
                />
                <p className="text-xs text-gray-500 mt-2">
                  Upload a photo (max 4MB) or paste a direct image URL, then click{' '}
                  <strong>Save Changes</strong> below.
                </p>
              </div>
            </div>
          </div>

          {/* Personal Information */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <User className="w-5 h-5 text-green-500" />
              Personal Information
            </h3>

            <div className="space-y-4">
              {/* Full Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    required
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
              </div>

              {/* Email */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">
                    Email Address
                  </label>
                  {emailVerified && !pendingEmail ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {pendingEmail ? 'Change Pending' : 'Unverified'}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                    required
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
                {(pendingEmail || !emailVerified) && (
                  <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {pendingEmail
                        ? `Pending switch to ${pendingEmail}. Verify the link in your inbox to activate it.`
                        : 'Your email is not verified yet.'}
                    </span>
                    <button
                      type="button"
                      disabled={resendingVerification}
                      onClick={async () => {
                        setResendingVerification(true);
                        setResendNotice(null);
                        try {
                          const res = await fetch('/api/auth/resend-verification', { method: 'POST' });
                          const d = await res.json();
                          setResendNotice(res.ok ? d.message || 'Verification link sent.' : d.error || 'Failed to resend.');
                        } catch {
                          setResendNotice('Failed to send verification email.');
                        } finally {
                          setResendingVerification(false);
                        }
                      }}
                      className="font-semibold underline hover:text-amber-700 disabled:opacity-50"
                    >
                      {resendingVerification ? 'Sending...' : 'Resend verification link'}
                    </button>
                    {resendNotice && <p className="w-full text-amber-800 font-medium">{resendNotice}</p>}
                  </div>
                )}
              </div>

              {/* Phone */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">
                    Phone Number
                  </label>
                  {phoneVerified ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Unverified
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="+90 xxx xxx xxxx"
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
                {!phoneVerified && (
                  <div className="mt-2">
                    <PhoneVerificationCard
                      compact
                      phone={formData.phone}
                      phoneVerified={phoneVerified}
                      onVerified={(verifiedPhone) => {
                        setFormData((prev) => ({ ...prev, phone: verifiedPhone }));
                        setPhoneVerified(true);
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Birth Date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Birth Date
                </label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    value={formData.birthDate}
                    onChange={(e) => setFormData(prev => ({ ...prev, birthDate: e.target.value }))}
                    max={new Date().toISOString().split('T')[0]}
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">Used to calculate your age</p>
              </div>
            </div>
          </div>

          {/* Notification Preferences */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Bell className="w-5 h-5 text-green-500" />
              Notification Preferences
            </h3>

            {/* Push Notifications Enable Button (only shown when Firebase push keys are configured) */}
            {isFirebasePushConfigured && (
            <div className="mb-6 p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {pushPermission === 'granted' ? (
                    <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center">
                      <BellRing className="w-5 h-5 text-white" />
                    </div>
                  ) : (
                    <div className="w-10 h-10 bg-gray-300 rounded-full flex items-center justify-center">
                      <BellOff className="w-5 h-5 text-gray-600" />
                    </div>
                  )}
                  <div>
                    <p className="font-semibold text-gray-900">Push Notifications</p>
                    <p className="text-sm text-gray-500">
                      {pushPermission === 'granted' 
                        ? 'Notifications enabled ✓' 
                        : pushPermission === 'denied'
                        ? 'Notifications blocked in browser'
                        : 'Get real-time updates about your orders'
                      }
                    </p>
                  </div>
                </div>
                
                {pushPermission !== 'granted' && isPushSupported && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={requestPushPermission}
                    disabled={isPushLoading || pushPermission === 'denied'}
                    className="px-4 py-2 bg-green-500 text-white text-sm font-medium rounded-lg hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {isPushLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Enabling...
                      </>
                    ) : pushPermission === 'denied' ? (
                      'Blocked'
                    ) : (
                      'Enable Notifications'
                    )}
                  </motion.button>
                )}
                
                {pushPermission === 'granted' && (
                  <span className="px-3 py-1 bg-green-100 text-green-700 text-sm font-medium rounded-full">
                    Active
                  </span>
                )}
              </div>
              
              {pushError && (
                <p className="mt-2 text-sm text-red-600">{pushError}</p>
              )}
              
              {!isPushSupported && (
                <p className="mt-2 text-sm text-amber-600">
                  Push notifications are not supported in this browser.
                </p>
              )}
            </div>
            )}

            <div className="space-y-3">
              {[
                { key: 'orderUpdates', label: 'Order Updates', desc: 'Get notified about your order status' },
                { key: 'rescueDeals', label: 'Rescue Deals', desc: 'Be first to know about new rescue offers' },
                { key: 'promotions', label: 'Promotions', desc: 'Receive special offers and discounts' },
                { key: 'newsletter', label: 'Newsletter', desc: 'Weekly tips and food waste facts' },
              ].map(item => (
                <label 
                  key={item.key}
                  className="flex items-center justify-between p-4 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div>
                    <p className="font-medium text-gray-900">{item.label}</p>
                    <p className="text-sm text-gray-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications[item.key as keyof typeof notifications]}
                    onChange={(e) => setNotifications(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    className="rounded border-gray-300 text-green-500 focus:ring-green-500 w-5 h-5"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Appearance / Dark Mode */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
              <Palette className="w-5 h-5 text-green-500" />
              Appearance &amp; Dark Mode
            </h3>
            <p className="text-gray-500 text-sm mb-4">
              Choose how RePlate looks across all pages, or automatically follow your device theme.
            </p>
            <ThemeSelectorCards />
          </div>

          {/* Security */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-green-500" />
              Security
            </h3>
            <p className="text-gray-500 text-sm mb-4">
              Change your account password directly, or request an email reset link if you forgot it.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/profile/security"
                className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-xl font-medium hover:bg-gray-800 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                Change Password
              </Link>
              <Link
                href="/forgot-password"
                className="inline-flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
              >
                Forgot Password?
              </Link>
            </div>
          </div>

          {/* Save Button */}
          <motion.button
            type="submit"
            disabled={isSaving}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-green-500 text-white rounded-xl font-bold text-lg hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                Save Changes
              </>
            )}
          </motion.button>

          {/* Danger Zone */}
          <div className="bg-white rounded-2xl shadow-sm border border-red-100 p-6">
            <h3 className="text-lg font-bold text-red-600 mb-2">Danger Zone</h3>
            <p className="text-gray-500 text-sm mb-4">
              Once you delete your account, there is no going back. All your data will be permanently removed.
            </p>
            
            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="px-4 py-2 border border-red-500 text-red-600 rounded-xl font-medium hover:bg-red-50 transition-colors"
              >
                Delete Account
              </button>
            ) : (
              <div className="bg-red-50 p-4 rounded-xl border border-red-200">
                <p className="font-bold text-red-800 mb-2">Are you absolutely sure?</p>
                <p className="text-sm text-red-600 mb-4">
                  This will permanently delete your account and all associated data. This action cannot be undone.
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-4 py-2 bg-white text-gray-700 rounded-lg font-medium hover:bg-gray-50 border border-gray-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={async () => {
                      setIsDeleting(true);
                      try {
                        const response = await fetch('/api/user/profile', {
                          method: 'DELETE',
                        });
                        if (response.ok) {
                          useAddressStore.getState().clearAddress();
                          await signOut({ callbackUrl: '/' });
                        } else {
                          const data = await response.json();
                          setErrorMessage(data.error || 'Failed to delete account');
                          setSaveStatus('error');
                        }
                      } catch (error) {
                        console.error('Delete account error:', error);
                        setErrorMessage('Failed to delete account');
                        setSaveStatus('error');
                      } finally {
                        setIsDeleting(false);
                        setShowDeleteConfirm(false);
                      }
                    }}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Deleting...
                      </>
                    ) : (
                      'Yes, Delete My Account'
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
