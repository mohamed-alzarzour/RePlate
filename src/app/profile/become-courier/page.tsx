// Customer "Become a Courier" Application & Verification Status Page
'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Bike,
  Car,
  Footprints,
  MapPin,
  Phone,
  FileCheck2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Send,
  Loader2,
  ArrowLeft,
  ArrowRight,
  MessageSquare,
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
} from 'lucide-react';
import { ALL_PRESET_WORLD_CITIES } from '@/lib/world-cities';
import { DualImageInput } from '@/presentation/components/common/DualImageInput';

type VehicleType = 'WALKING' | 'BICYCLE' | 'MOTORCYCLE' | 'CAR';

interface ApplicationMessage {
  id: string;
  content: string;
  isFromAdmin: boolean;
  attachmentUrl?: string | null;
  createdAt: string;
  sender?: { id: string; name: string; role: string } | null;
}

interface CourierApplicationRecord {
  id: string;
  city: string;
  phone: string;
  vehicleType: VehicleType;
  licensePlate: string | null;
  licenseNumber: string | null;
  nationalIdNumber: string | null;
  licenseImageUrl: string | null;
  vehicleImageUrl: string | null;
  notes: string | null;
  status: 'PENDING' | 'MORE_INFO_REQUESTED' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'RESIGNED';
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  reviewedByAdmin?: {
    id: string;
    name: string;
    employeeNumber: string | null;
    adminTier: string | null;
  } | null;
  messages: ApplicationMessage[];
}

const VEHICLE_OPTIONS: Array<{
  value: VehicleType;
  label: string;
  desc: string;
  needsPlate: boolean;
  icon: React.ReactNode;
}> = [
  {
    value: 'MOTORCYCLE',
    label: 'Motorcycle / Scooter',
    desc: 'Fastest city deliveries',
    needsPlate: true,
    icon: <Bike className="w-5 h-5" />,
  },
  {
    value: 'BICYCLE',
    label: 'Bicycle / E-Bike',
    desc: 'Zero-emission neighborhood runs',
    needsPlate: false,
    icon: <Bike className="w-5 h-5" />,
  },
  {
    value: 'CAR',
    label: 'Car',
    desc: 'Larger orders & longer routes',
    needsPlate: true,
    icon: <Car className="w-5 h-5" />,
  },
  {
    value: 'WALKING',
    label: 'Walking',
    desc: 'Short downtown radius',
    needsPlate: false,
    icon: <Footprints className="w-5 h-5" />,
  },
];

export default function BecomeCourierPage() {
  const router = useRouter();
  const { update: updateSession } = useSession();

  const [loading, setLoading] = useState(true);
  const [currentRole, setCurrentRole] = useState<string>('CUSTOMER');
  const [application, setApplication] = useState<CourierApplicationRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activatingPortal, setActivatingPortal] = useState(false);

  // Application form fields
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('MOTORCYCLE');
  const [licensePlate, setLicensePlate] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [nationalIdNumber, setNationalIdNumber] = useState('');
  const [licenseImageUrl, setLicenseImageUrl] = useState<string | null>(null);
  const [vehicleImageUrl, setVehicleImageUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  // Reply thread fields
  const [replyText, setReplyText] = useState('');
  const [replyAttachmentUrl, setReplyAttachmentUrl] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);

  const loadApplication = useCallback(async () => {
    try {
      const res = await fetch('/api/courier/apply', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load courier application');
      setCurrentRole(data.currentRole || 'CUSTOMER');
      setApplication(data.application || null);
      if (data.userDefaults) {
        setCity((prev) => prev || data.userDefaults.city || '');
        setPhone((prev) => prev || data.userDefaults.phone || '');
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load application');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/courier/apply', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load courier application');
        const nextRole = data.currentRole || 'CUSTOMER';
        const nextApp: CourierApplicationRecord | null = data.application || null;
        setCurrentRole(nextRole);
        setApplication(nextApp);

        // Prefill form from previous REJECTED application so user doesn't re-enter everything
        if (nextApp && nextApp.status === 'REJECTED') {
          setCity((prev) => prev || nextApp.city || data.userDefaults?.city || '');
          setPhone((prev) => prev || nextApp.phone || data.userDefaults?.phone || '');
          setVehicleType(nextApp.vehicleType || 'MOTORCYCLE');
          setLicensePlate((prev) => prev || nextApp.licensePlate || '');
          setLicenseNumber((prev) => prev || nextApp.licenseNumber || '');
          setNationalIdNumber((prev) => prev || nextApp.nationalIdNumber || '');
          setLicenseImageUrl((prev) => prev ?? nextApp.licenseImageUrl ?? null);
          setVehicleImageUrl((prev) => prev ?? nextApp.vehicleImageUrl ?? null);
          setNotes((prev) => prev || nextApp.notes || '');
        } else if (data.userDefaults) {
          setCity((prev) => prev || data.userDefaults.city || '');
          setPhone((prev) => prev || data.userDefaults.phone || '');
        }

        // Auto-activate fresh JWT role & jump to /courier when redirected with ?activate=1
        const wantsActivate =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('activate') === '1';
        if (wantsActivate && nextRole === 'COURIER') {
          setActivatingPortal(true);
          try {
            await updateSession();
          } catch {
            // Proceed anyway
          }
          if (!cancelled) {
            router.replace('/courier');
            router.refresh();
          }
          return;
        }
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load application');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, updateSession]);

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/courier/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: city.trim(),
          phone: phone.trim(),
          vehicleType,
          licensePlate: licensePlate.trim() || null,
          licenseNumber: licenseNumber.trim() || null,
          nationalIdNumber: nationalIdNumber.trim() || null,
          licenseImageUrl,
          vehicleImageUrl,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit application');
      setSuccessMsg(
        `Your courier application for ${city.trim()} has been sent directly to your local area administrators!`
      );
      await loadApplication();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!application || !replyText.trim()) return;
    setSendingReply(true);
    setError(null);
    try {
      const res = await fetch('/api/courier/apply/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: application.id,
          content: replyText.trim(),
          attachmentUrl: replyAttachmentUrl,
          ...(replyAttachmentUrl ? { licenseImageUrl: replyAttachmentUrl } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send reply');
      setReplyText('');
      setReplyAttachmentUrl(null);
      await loadApplication();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleEnterCourierPortal = async () => {
    setActivatingPortal(true);
    try {
      await updateSession();
    } catch {
      // Proceed to courier portal; server middleware/auth verifies fresh DB role
    } finally {
      router.push('/courier');
      router.refresh();
    }
  };

  const needsPlate = vehicleType === 'MOTORCYCLE' || vehicleType === 'CAR';
  const isSuspendedCourier =
    currentRole !== 'COURIER' &&
    (application?.status === 'SUSPENDED' || application?.status === 'APPROVED');
  const hasActiveApplication =
    application &&
    (application.status === 'PENDING' || application.status === 'MORE_INFO_REQUESTED');

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-green-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Profile
          </Link>
        </div>

        {/* Hero Banner */}
        <div className="bg-gradient-to-r from-sky-600 to-emerald-600 rounded-2xl p-6 text-white shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-white/15 rounded-2xl shrink-0">
              <Bike className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Become a RePlate Courier</h1>
              <p className="text-sm text-sky-50 mt-1">
                Apply using your existing customer account. Your application is sent directly to the
                local administrators in your city — once verified, the Courier Portal unlocks right
                inside your account.
              </p>
            </div>
          </div>
        </div>

        {currentRole !== 'COURIER' && application?.status === 'RESIGNED' && (
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl text-sm text-blue-900 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Previous Courier Resignation Approved</p>
              <p className="text-xs text-blue-800 mt-0.5">
                You previously stepped down from the courier fleet cleanly.
                {application.reviewNote ? ` Admin note: "${application.reviewNote}"` : ''} You can
                submit a new application below anytime if you would like to deliver again.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-sm text-green-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successMsg}
          </div>
        )}

        {/* Suspended Courier Notice + Direct Appeal / Support Chat */}
        {isSuspendedCourier && application ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900 space-y-2.5">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-red-100 text-red-700 rounded-xl shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-bold text-base">
                    Your RePlate Courier Access Has Been Suspended
                  </h2>
                  <p className="text-xs leading-relaxed">
                    Your account has been returned to a standard <strong>Customer</strong> account.
                    You can continue ordering meals normally, and you can message your local{' '}
                    <strong>{application.city}</strong> administrator below for an explanation or to
                    request reinstatement.
                  </p>
                </div>
              </div>
              <div className="p-3.5 bg-white border border-red-200 rounded-xl text-xs space-y-1">
                <p className="font-bold text-red-800 uppercase tracking-wide text-[11px]">
                  Reason from Area Administrator
                  {application.reviewedByAdmin?.name ? ` (${application.reviewedByAdmin.name})` : ''}
                </p>
                <p className="text-gray-800 whitespace-pre-wrap">
                  {application.status === 'SUSPENDED' && application.reviewNote
                    ? application.reviewNote
                    : 'Your courier privileges were suspended by an area administrator. Send a message below for an explanation or to request reinstatement.'}
                </p>
                {application.reviewedAt && (
                  <p className="text-[11px] text-gray-500 pt-1">
                    Updated: {new Date(application.reviewedAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>

            {/* Direct Suspension Appeal & Support Thread */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-red-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  Support &amp; Explanation Thread with {application.city} Area Admin
                </h3>
              </div>

              <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
                {application.messages.length === 0 ? (
                  <p className="text-xs text-gray-500 text-center py-6">
                    Send a message below to ask your area administrator for details or request reinstatement.
                  </p>
                ) : (
                  application.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.isFromAdmin ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                          m.isFromAdmin
                            ? 'bg-red-50 text-red-950 border border-red-200'
                            : 'bg-green-600 text-white'
                        }`}
                      >
                        <p
                          className={`text-[11px] font-semibold mb-1 ${
                            m.isFromAdmin ? 'text-red-700' : 'text-green-100'
                          }`}
                        >
                          {m.isFromAdmin ? `${m.sender?.name || 'Area Admin'} (Admin)` : 'You'} ·{' '}
                          {new Date(m.createdAt).toLocaleString()}
                        </p>
                        <p className="whitespace-pre-wrap">{m.content}</p>
                        {m.attachmentUrl && (
                          <a
                            href={m.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block mt-2 underline text-xs font-semibold"
                          >
                            View Attached Document
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendReply} className="p-4 border-t border-gray-100 space-y-3">
                <textarea
                  rows={2}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write to your area admin to request an explanation, provide context, or appeal for reinstatement..."
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
                <DualImageInput
                  endpoint="courierDocument"
                  label="Attach Supporting Document / Photo (Optional)"
                  value={replyAttachmentUrl}
                  onChange={setReplyAttachmentUrl}
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {sendingReply ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Send Message to Area Admin
                </button>
              </form>
            </div>
          </div>
        ) : currentRole === 'COURIER' ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-100 text-emerald-700 rounded-xl">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  You&apos;re Approved as a RePlate Courier!
                </h2>
                <p className="text-sm text-gray-600">
                  {application
                    ? `Approved for ${application.city} (${application.vehicleType.toLowerCase()}${application.licensePlate ? ` · ${application.licensePlate}` : ''}).`
                    : 'Your account already has active Courier Portal access.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={activatingPortal}
              onClick={() => void handleEnterCourierPortal()}
              className="w-full sm:w-auto px-6 py-3 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {activatingPortal ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Bike className="w-4 h-4" />
              )}
              Open Courier Portal
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : currentRole !== 'CUSTOMER' ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-6 text-sm text-gray-700">
            Only standard Customer accounts can apply to become a courier. Your current account role
            is <strong>{currentRole}</strong>.
          </div>
        ) : hasActiveApplication && application ? (
          /* Active Application Status + Direct Admin Verification Thread */
          <div className="space-y-5">
            <div
              className={`rounded-2xl border p-5 ${
                application.status === 'MORE_INFO_REQUESTED'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-start gap-3">
                {application.status === 'MORE_INFO_REQUESTED' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h2 className="font-bold text-base">
                    {application.status === 'MORE_INFO_REQUESTED'
                      ? 'Action Required: Your Area Admin Requested More Details'
                      : `Application Under Review by ${application.city} Area Admins`}
                  </h2>
                  <p className="text-xs mt-1 opacity-90">
                    {application.status === 'MORE_INFO_REQUESTED'
                      ? application.reviewNote ||
                        'Please check the message below and reply with the requested license or vehicle info.'
                      : 'Your local City & Regional administrators have been notified. You will receive an in-app notification as soon as they review your documents.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Submitted Application Summary */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
              <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-green-600" />
                Submitted Verification Details
              </h3>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-gray-50 rounded-xl">
                  <p className="text-gray-500">Operating City</p>
                  <p className="font-bold text-gray-900 mt-0.5">{application.city}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl">
                  <p className="text-gray-500">Vehicle</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {application.vehicleType}
                    {application.licensePlate ? ` · ${application.licensePlate}` : ''}
                  </p>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl">
                  <p className="text-gray-500">Phone</p>
                  <p className="font-bold text-gray-900 mt-0.5">{application.phone}</p>
                </div>
              </div>

              {(application.licenseImageUrl || application.vehicleImageUrl) && (
                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  {application.licenseImageUrl && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Driver&apos;s License / ID Photo</p>
                      <div className="relative h-36 rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                        <Image
                          src={application.licenseImageUrl}
                          alt="License document"
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                    </div>
                  )}
                  {application.vehicleImageUrl && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Vehicle Photo</p>
                      <div className="relative h-36 rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                        <Image
                          src={application.vehicleImageUrl}
                          alt="Vehicle document"
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Direct Verification Thread with Area Admins */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-sky-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  Verification Chat with {application.city} Area Admin
                </h3>
              </div>

              <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
                {application.messages.length === 0 ? (
                  <p className="text-xs text-gray-500 text-center py-6">
                    No messages yet. You can add any extra verification notes or documents below.
                  </p>
                ) : (
                  application.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.isFromAdmin ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                          m.isFromAdmin
                            ? 'bg-indigo-50 text-indigo-950 border border-indigo-200'
                            : 'bg-green-600 text-white'
                        }`}
                      >
                        <p
                          className={`text-[11px] font-semibold mb-1 ${
                            m.isFromAdmin ? 'text-indigo-700' : 'text-green-100'
                          }`}
                        >
                          {m.isFromAdmin ? `${m.sender?.name || 'Area Admin'} (Admin)` : 'You'} ·{' '}
                          {new Date(m.createdAt).toLocaleString()}
                        </p>
                        <p className="whitespace-pre-wrap">{m.content}</p>
                        {m.attachmentUrl && (
                          <a
                            href={m.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block mt-2 underline text-xs font-semibold"
                          >
                            View Attached Document
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendReply} className="p-4 border-t border-gray-100 space-y-3">
                <textarea
                  rows={2}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Reply to your area admin or share extra details..."
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 outline-none"
                />
                <DualImageInput
                  endpoint="courierDocument"
                  label="Attach Updated License / ID Photo (Optional)"
                  value={replyAttachmentUrl}
                  onChange={setReplyAttachmentUrl}
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="px-4 py-2.5 bg-green-600 text-white rounded-xl text-xs font-bold hover:bg-green-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {sendingReply ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Send Reply to Area Admin
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* New Application Form (or Re-apply after Rejection) */
          <form
            onSubmit={handleSubmitApplication}
            className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-5"
          >
            {application?.status === 'REJECTED' && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Previous application was not approved</p>
                  <p className="mt-0.5">
                    {application.reviewNote || 'Please review your details and re-apply below.'}
                  </p>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Delivery City / Region *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    list="courier-city-list"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Karabük, Kastamonu, Istanbul"
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 outline-none"
                  />
                  <datalist id="courier-city-list">
                    {ALL_PRESET_WORLD_CITIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Your application will be routed strictly to this city&apos;s administrators.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Contact Phone Number *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+90 555 123 4567"
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Vehicle Type Cards */}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-2">Vehicle Type *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {VEHICLE_OPTIONS.map((v) => {
                  const active = vehicleType === v.value;
                  return (
                    <button
                      key={v.value}
                      type="button"
                      onClick={() => setVehicleType(v.value)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-green-50 border-green-500 ring-2 ring-green-200 text-green-900'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-green-300'
                      }`}
                    >
                      <div className="mb-1.5 text-green-600">{v.icon}</div>
                      <p className="text-xs font-bold">{v.label}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">{v.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* License & ID Details */}
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  License Plate {needsPlate ? '*' : '(Optional)'}
                </label>
                <input
                  type="text"
                  required={needsPlate}
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value)}
                  placeholder="e.g. 78 REP 42"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Driver&apos;s License Number
                </label>
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="License # (if applicable)"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  National ID / Passport #
                </label>
                <input
                  type="text"
                  value={nationalIdNumber}
                  onChange={(e) => setNationalIdNumber(e.target.value)}
                  placeholder="For identity verification"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
                />
              </div>
            </div>

            {/* Document Photo Uploads */}
            <div className="grid sm:grid-cols-2 gap-4 pt-1">
              <DualImageInput
                endpoint="courierDocument"
                label="Driver's License / ID Photo"
                value={licenseImageUrl}
                onChange={setLicenseImageUrl}
              />
              <DualImageInput
                endpoint="courierDocument"
                label="Vehicle / Registration Photo (Optional)"
                value={vehicleImageUrl}
                onChange={setVehicleImageUrl}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Availability &amp; Notes for Your Local Admin
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share your preferred delivery hours, experience, or anything helpful for verification..."
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 shadow-sm"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileCheck2 className="w-4 h-4" />
              )}
              Submit Courier Application to Area Admin
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
