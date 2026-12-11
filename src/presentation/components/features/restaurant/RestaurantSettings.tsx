'use client';

import { useState, useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  Save,
  MapPin,
  Clock,
  Info,
  UtensilsCrossed,
  AlertCircle,
  Loader2,
  Check,
  CreditCard,
  Wifi,
  Users,
  Globe,
  Facebook,
  Instagram,
  Twitter,
  Truck,
  Power,
  CalendarClock,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { DualImageInput } from '../../common/DualImageInput';
import { ALL_PRESET_WORLD_CITIES } from '@/lib/world-cities';

interface OperatingHourEntry {
  day: string;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
  rescueStartTime: string;
  rescueEndTime: string;
}

interface RestaurantSettingsFormData {
  name: string;
  description: string;
  phone: string;
  website: string;
  email: string;
  address: string;
  buildingNo: string;
  floor: string;
  suite: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  latitude: number;
  longitude: number;
  deliveryFee: number;
  minimumOrderAmount: number;
  estimatedPrepTime: number;
  deliveryRadius: number;
  cuisineTags: string[];
  priceRange: string;
  paymentMethods: string[];
  amenities: string[];
  capacity: number;
  socialMedia: {
    facebook: string;
    instagram: string;
    twitter: string;
  };
  imageUrl: string;
  coverImage: string;
  themeColor: string;
  autoOpenEnabled: boolean;
  operatingHours: OperatingHourEntry[];
}

const DEFAULT_HOURS: OperatingHourEntry[] = [
  { day: 'Monday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Tuesday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Wednesday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Thursday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Friday', openTime: '09:00', closeTime: '23:30', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Saturday', openTime: '10:00', closeTime: '23:30', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Sunday', openTime: '10:00', closeTime: '22:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
];

const DEFAULT_DATA: RestaurantSettingsFormData = {
  name: '',
  description: '',
  phone: '',
  website: '',
  email: '',
  address: '',
  buildingNo: '',
  floor: '',
  suite: '',
  city: 'Karabük',
  state: 'Karabük',
  zipCode: '78000',
  country: 'Turkey',
  latitude: 41.2061,
  longitude: 32.6204,
  deliveryFee: 15,
  minimumOrderAmount: 80,
  estimatedPrepTime: 30,
  deliveryRadius: 10,
  cuisineTags: [],
  priceRange: '$$',
  paymentMethods: ['Cash', 'Credit/Debit Card', 'Online (Stripe)'],
  amenities: [],
  capacity: 0,
  socialMedia: { facebook: '', instagram: '', twitter: '' },
  imageUrl: '',
  coverImage: '',
  themeColor: '#22C55E',
  autoOpenEnabled: true,
  operatingHours: DEFAULT_HOURS,
};

const AMENITIES_LIST = [
  'Wifi',
  'Outdoor Seating',
  'Parking',
  'Wheelchair Accessible',
  'Family Friendly',
  'Takeaway Counter',
  'Halal Certified',
];

const PAYMENT_METHODS = [
  'Cash',
  'Credit/Debit Card',
  'Online (Stripe)',
  'Sodexo',
  'Multinet',
  'Ticket Restaurant',
];

const CUISINES = [
  'Main Course',
  'Starters',
  'Kebabs & Grill',
  'Turkish',
  'Bakery',
  'BBQ',
  'Breakfast',
  'Burgers',
  'Chicken',
  'Coffee',
  'Desserts',
  'Drinks',
  'Fast Food',
  'Gluten-Free',
  'Halal',
  'Healthy',
  'Italian',
  'Mediterranean',
  'Pizza',
  'Salads',
  'Sandwiches',
  'Seafood',
  'Sides',
  'Soup',
  'Street Food',
  'Sushi',
  'Traditional',
  'Vegan',
  'Vegetarian',
];

const DAY_FORMAT_MAP: Record<string, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
  Monday: 'Monday',
  Tuesday: 'Tuesday',
  Wednesday: 'Wednesday',
  Thursday: 'Thursday',
  Friday: 'Friday',
  Saturday: 'Saturday',
  Sunday: 'Sunday',
};

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface RawHourRow {
  dayOfWeek?: string;
  day?: string;
  openTime?: string;
  closeTime?: string;
  isClosed?: boolean;
  rescueStartTime?: string | null;
  rescueEndTime?: string | null;
}

function mapHours(hours?: RawHourRow[]): OperatingHourEntry[] {
  if (!Array.isArray(hours) || hours.length === 0) return DEFAULT_HOURS;
  const byDay = new Map<string, OperatingHourEntry>();
  for (const h of hours) {
    const rawKey = h.dayOfWeek || h.day || '';
    const day = DAY_FORMAT_MAP[rawKey];
    if (!day) continue;
    byDay.set(day, {
      day,
      openTime: h.openTime || '09:00',
      closeTime: h.closeTime || '23:00',
      isClosed: Boolean(h.isClosed),
      rescueStartTime: h.rescueStartTime || '21:00',
      rescueEndTime: h.rescueEndTime || '02:00',
    });
  }
  return DAY_ORDER.map(
    (day) => byDay.get(day) || DEFAULT_HOURS.find((d) => d.day === day)!
  );
}

interface PendingReq {
  id?: string;
  status: string;
  adminNote?: string | null;
  data?: Record<string, unknown>;
}

interface RestaurantSettingsProps {
  restaurantId?: string;
  onUpdate?: () => void;
}

export function RestaurantSettings({ restaurantId, onUpdate }: RestaurantSettingsProps) {
  const [activeTab, setActiveTab] = useState<'general' | 'location' | 'details' | 'schedule'>(
    'general'
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRequest, setPendingRequest] = useState<PendingReq | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<RestaurantSettingsFormData | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors, isDirty },
  } = useForm<RestaurantSettingsFormData>({
    defaultValues: DEFAULT_DATA,
  });

  const watchedImageUrl = useWatch({ control, name: 'imageUrl' });
  const watchedCoverImage = useWatch({ control, name: 'coverImage' });
  const watchedThemeColor = useWatch({ control, name: 'themeColor' });
  const watchedAutoOpenEnabled = useWatch({ control, name: 'autoOpenEnabled' });
  const watchedCuisineTags = useWatch({ control, name: 'cuisineTags' }) || [];
  const watchedOperatingHours = useWatch({ control, name: 'operatingHours' }) || DEFAULT_HOURS;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
        const response = await fetch(`/api/restaurant${qs}`);
        const data = await response.json();
        if (cancelled) return;

        if (data.restaurant) {
          const r = data.restaurant;
          const pending: PendingReq | null = data.pendingRequest || null;
          setPendingRequest(pending);

          const pendingData =
            pending && (pending.status === 'CHANGES_REQUESTED' || pending.status === 'PENDING')
              ? pending.data || {}
              : {};

          // Safely unpack nested address from pendingRequest without ever turning street into [object Object]
          const pendingAddr =
            pendingData.address && typeof pendingData.address === 'object'
              ? (pendingData.address as Record<string, string | undefined>)
              : null;

          const resolvedStreet =
            typeof pendingData.address === 'string'
              ? pendingData.address
              : pendingAddr?.street ?? r.address ?? '';

          const social = (r.socialMedia as Record<string, string> | null) || {};
          const rawHours = (pendingData.operatingHours as RawHourRow[] | undefined) || r.operatingHours;

          const initialForm: RestaurantSettingsFormData = {
            name: (typeof pendingData.name === 'string' ? pendingData.name : r.name) || '',
            description:
              (typeof pendingData.description === 'string'
                ? pendingData.description
                : r.description) || '',
            phone: (typeof pendingData.phone === 'string' ? pendingData.phone : r.phone) || '',
            website: r.website || '',
            email: r.email || '',
            address: resolvedStreet,
            buildingNo: pendingAddr?.buildingNo ?? r.buildingNo ?? '',
            floor: pendingAddr?.floor ?? r.floor ?? '',
            suite: pendingAddr?.suite ?? r.suite ?? '',
            city: pendingAddr?.city ?? r.city ?? 'Karabük',
            state: pendingAddr?.state ?? r.state ?? 'Karabük',
            zipCode: pendingAddr?.zipCode ?? r.zipCode ?? '78000',
            country: pendingAddr?.country ?? r.country ?? 'Turkey',
            latitude: typeof r.latitude === 'number' ? r.latitude : 41.2061,
            longitude: typeof r.longitude === 'number' ? r.longitude : 32.6204,
            deliveryFee: typeof r.deliveryFee === 'number' ? r.deliveryFee : 15,
            minimumOrderAmount: typeof r.minimumOrderAmount === 'number' ? r.minimumOrderAmount : 80,
            estimatedPrepTime: typeof r.estimatedPrepTime === 'number' ? r.estimatedPrepTime : 30,
            deliveryRadius: typeof r.deliveryRadius === 'number' ? r.deliveryRadius : 10,
            cuisineTags: Array.isArray(r.enabledCategories) ? r.enabledCategories : [],
            priceRange: r.priceRange || '$$',
            paymentMethods: Array.isArray(r.paymentMethods) ? r.paymentMethods : [],
            amenities: Array.isArray(r.amenities) ? r.amenities : [],
            capacity: typeof r.capacity === 'number' ? r.capacity : 0,
            socialMedia: {
              facebook: social.facebook || '',
              instagram: social.instagram || '',
              twitter: social.twitter || '',
            },
            imageUrl: r.imageUrl || '',
            coverImage: r.coverImage || '',
            themeColor: r.themeColor || '#22C55E',
            autoOpenEnabled: r.autoOpenEnabled !== false,
            operatingHours: mapHours(rawHours),
          };
          setInitialSnapshot(initialForm);
          reset(initialForm);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          setError('Failed to load restaurant settings');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantId, reset]);

  const isChangesRequested = pendingRequest?.status === 'CHANGES_REQUESTED';

  const onSubmit = async (formData: RestaurantSettingsFormData) => {
    setIsSaving(true);
    setError(null);
    try {
      const prev = initialSnapshot;
      const forceResubmitSensitive = pendingRequest?.status === 'CHANGES_REQUESTED';

      const payload: Record<string, unknown> = {
        restaurantId,
        email: formData.email,
        website: formData.website,
        socialMedia: formData.socialMedia,
        priceRange: formData.priceRange,
        paymentMethods: formData.paymentMethods,
        amenities: formData.amenities,
        capacity: Number.isFinite(formData.capacity) ? formData.capacity : 0,
        latitude: formData.latitude,
        longitude: formData.longitude,
        deliveryFee: formData.deliveryFee,
        minimumOrderAmount: formData.minimumOrderAmount,
        estimatedPrepTime: formData.estimatedPrepTime,
        deliveryRadius: formData.deliveryRadius,
        enabledCategories: formData.cuisineTags,
        imageUrl: formData.imageUrl || null,
        coverImage: formData.coverImage || null,
        themeColor: formData.themeColor || '#22C55E',
        autoOpenEnabled: Boolean(formData.autoOpenEnabled),
      };

      // Only send approval-gated sensitive fields when actually modified (or when resubmitting requested changes)
      if (!prev || forceResubmitSensitive || formData.name !== prev.name) {
        payload.name = formData.name;
      }
      if (!prev || forceResubmitSensitive || formData.description !== prev.description) {
        payload.description = formData.description;
      }
      if (!prev || forceResubmitSensitive || formData.phone !== prev.phone) {
        payload.phone = formData.phone;
      }
      const nextAddress = {
        street: formData.address,
        buildingNo: formData.buildingNo,
        floor: formData.floor,
        suite: formData.suite,
        city: formData.city,
        state: formData.state,
        zipCode: formData.zipCode,
        country: formData.country,
      };
      const prevAddress = prev
        ? {
            street: prev.address,
            buildingNo: prev.buildingNo,
            floor: prev.floor,
            suite: prev.suite,
            city: prev.city,
            state: prev.state,
            zipCode: prev.zipCode,
            country: prev.country,
          }
        : null;
      if (!prevAddress || forceResubmitSensitive || JSON.stringify(nextAddress) !== JSON.stringify(prevAddress)) {
        payload.address = nextAddress;
      }
      if (
        !prev ||
        forceResubmitSensitive ||
        JSON.stringify(formData.operatingHours) !== JSON.stringify(prev.operatingHours)
      ) {
        payload.operatingHours = formData.operatingHours;
      }

      const res = await fetch('/api/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to save settings');

      if (result.pendingApproval) {
        setPendingRequest({ id: result.modificationId, status: 'PENDING' });
      }
      setInitialSnapshot(formData);
      reset(formData);

      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
      onUpdate?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const tabs = [
    {
      id: 'general' as const,
      label: 'General & Branding',
      icon: Info,
      hasError: Boolean(errors.name || errors.phone || errors.email),
    },
    {
      id: 'location' as const,
      label: 'Location & Delivery',
      icon: MapPin,
      hasError: Boolean(errors.address || errors.city),
    },
    { id: 'details' as const, label: 'Details & Amenities', icon: UtensilsCrossed, hasError: false },
    { id: 'schedule' as const, label: 'Hours & Rescue Window', icon: Clock, hasError: false },
  ];

  const errorList = Object.entries(errors)
    .map(([field, val]) => `${field}: ${val?.message || 'Required'}`)
    .filter(Boolean);

  if (isLoading) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      {pendingRequest && (
        <div
          className={`mb-6 p-4 rounded-xl border flex items-start gap-3 ${
            isChangesRequested
              ? 'bg-orange-50 border-orange-200 text-orange-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
          <div>
            <h4 className="font-bold text-sm uppercase tracking-wide mb-1">
              {isChangesRequested ? 'Action Required by Admin' : 'Sensitive Changes Under Review'}
            </h4>
            <p className="text-sm">
              {isChangesRequested
                ? 'An administrator requested changes before approving your profile update.'
                : 'Identity, address, or schedule changes are queued for Admin approval. Operational settings (delivery fee, branding, amenities) apply immediately.'}
            </p>
            {pendingRequest.adminNote && (
              <div className="mt-2 p-2.5 bg-white/70 rounded-lg text-sm border border-orange-100">
                <span className="font-semibold">Admin Note:</span> {pendingRequest.adminNote}
              </div>
            )}
          </div>
        </div>
      )}

      {(error || errorList.length > 0) && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            {error && <p className="font-medium">{error}</p>}
            {errorList.length > 0 && (
              <p className="text-xs mt-1">Please fix required fields: {errorList.join(' • ')}</p>
            )}
          </div>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: showSuccess ? 1 : 0, y: showSuccess ? 0 : -20 }}
        className="fixed top-20 right-4 bg-green-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 z-50 pointer-events-none"
      >
        <Check className="w-5 h-5" />
        Settings saved successfully!
      </motion.div>

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="flex gap-2 mb-6 border-b border-gray-200 pb-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 font-medium text-sm rounded-t-lg transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white border-b-2 border-orange-500 text-orange-600'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.hasError && <span className="w-2 h-2 rounded-full bg-red-500" />}
              </button>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8 min-h-[400px]">
          {activeTab === 'general' && (
            <div className="space-y-6 max-w-3xl">
              <div className="grid sm:grid-cols-2 gap-6">
                <DualImageInput
                  label="Restaurant Logo"
                  value={watchedImageUrl || null}
                  onChange={(url) => setValue('imageUrl', url || '', { shouldDirty: true })}
                  endpoint="restaurantBanner"
                />
                <DualImageInput
                  label="Storefront Cover Banner"
                  value={watchedCoverImage || null}
                  onChange={(url) => setValue('coverImage', url || '', { shouldDirty: true })}
                  endpoint="restaurantBanner"
                />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Restaurant Name *
                  </label>
                  <input
                    {...register('name', { required: 'Restaurant name is required' })}
                    className="w-full p-2.5 border rounded-xl focus:ring-2 focus:ring-orange-500 outline-none text-sm"
                  />
                  {errors.name && (
                    <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    {...register('phone', { required: 'Phone number is required' })}
                    placeholder="+90 532 000 0000"
                    className="w-full p-2.5 border rounded-xl focus:ring-2 focus:ring-orange-500 outline-none text-sm"
                  />
                  {errors.phone && (
                    <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  {...register('description')}
                  rows={3}
                  className="w-full p-2.5 border rounded-xl focus:ring-2 focus:ring-orange-500 outline-none text-sm"
                />
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                    <input
                      {...register('website')}
                      className="w-full pl-9 p-2.5 border rounded-xl text-sm"
                      placeholder="https://example.com"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Contact Email
                  </label>
                  <input
                    {...register('email')}
                    type="email"
                    className="w-full p-2.5 border rounded-xl text-sm"
                    placeholder="info@restaurant.com"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Brand Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      {...register('themeColor')}
                      className="h-10 w-12 rounded-lg border cursor-pointer"
                    />
                    <span className="text-xs font-mono text-gray-500">{watchedThemeColor}</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-3">Social Media</h4>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="flex items-center gap-2">
                    <Facebook className="w-4 h-4 text-blue-600 shrink-0" />
                    <input
                      {...register('socialMedia.facebook')}
                      className="flex-1 p-2 border rounded-lg text-xs"
                      placeholder="Facebook URL"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Instagram className="w-4 h-4 text-pink-600 shrink-0" />
                    <input
                      {...register('socialMedia.instagram')}
                      className="flex-1 p-2 border rounded-lg text-xs"
                      placeholder="Instagram URL"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Twitter className="w-4 h-4 text-blue-400 shrink-0" />
                    <input
                      {...register('socialMedia.twitter')}
                      className="flex-1 p-2 border rounded-lg text-xs"
                      placeholder="Twitter/X URL"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'location' && (
            <div className="space-y-6 max-w-2xl">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City *</label>
                  <input
                    type="text"
                    list="restaurant-settings-world-cities"
                    {...register('city', { required: 'City is required' })}
                    placeholder="e.g. Karabük, Istanbul, Berlin, London..."
                    className="w-full p-2.5 border rounded-xl bg-white text-sm"
                  />
                  <datalist id="restaurant-settings-world-cities">
                    {ALL_PRESET_WORLD_CITIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                  <input
                    {...register('country')}
                    className="w-full p-2.5 border rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Street Address *
                </label>
                <input
                  {...register('address', { required: 'Street address is required' })}
                  placeholder="e.g., 100. Yıl Mah. Atatürk Bulvarı"
                  className="w-full p-2.5 border rounded-xl text-sm"
                />
                {errors.address && (
                  <p className="text-xs text-red-600 mt-1">{errors.address.message}</p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Building No</label>
                  <input {...register('buildingNo')} className="w-full p-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Floor</label>
                  <input {...register('floor')} className="w-full p-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Unit / Suite</label>
                  <input {...register('suite')} className="w-full p-2 border rounded-xl text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Province</label>
                  <input {...register('state')} className="w-full p-2 border rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Postal Code</label>
                  <input {...register('zipCode')} className="w-full p-2 border rounded-xl text-sm" />
                </div>
              </div>

              {/* Delivery Settings */}
              <div className="pt-4 border-t border-gray-100">
                <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-orange-500" /> Delivery Configuration
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Delivery Fee (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      {...register('deliveryFee', { valueAsNumber: true })}
                      className="w-full p-2 border rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Min Order (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="5"
                      {...register('minimumOrderAmount', { valueAsNumber: true })}
                      className="w-full p-2 border rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Prep Time (min)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      {...register('estimatedPrepTime', { valueAsNumber: true })}
                      className="w-full p-2 border rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Radius (km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      {...register('deliveryRadius', { valueAsNumber: true })}
                      className="w-full p-2 border rounded-xl text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'details' && (
            <div className="space-y-8 max-w-3xl">
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Price Tier</label>
                  <div className="flex gap-2">
                    {['₺', '₺₺', '₺₺₺', '₺₺₺₺'].map((label, idx) => {
                      const val = '$'.repeat(idx + 1);
                      return (
                        <label key={val} className="cursor-pointer">
                          <input
                            type="radio"
                            {...register('priceRange')}
                            value={val}
                            className="peer sr-only"
                          />
                          <span className="block px-4 py-2 border rounded-lg peer-checked:bg-green-600 peer-checked:text-white peer-checked:border-green-600 hover:bg-gray-50 font-bold text-sm">
                            {label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Seating Capacity
                  </label>
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-gray-400" />
                    <input
                      {...register('capacity', { valueAsNumber: true })}
                      type="number"
                      min={0}
                      className="w-24 p-2 border rounded-xl text-sm"
                    />
                    <span className="text-gray-500 text-sm">guests</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Enabled Menu Categories
                </label>
                <div className="flex flex-wrap gap-2 p-3 border rounded-xl">
                  {CUISINES.map((c) => {
                    const isSelected = watchedCuisineTags.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          const updated = isSelected
                            ? watchedCuisineTags.filter((x) => x !== c)
                            : [...watchedCuisineTags, c];
                          setValue('cuisineTags', updated, { shouldDirty: true });
                        }}
                        className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                          isSelected
                            ? 'bg-orange-100 border-orange-300 text-orange-800 font-semibold'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                  <CreditCard className="w-4 h-4" /> Accepted Payment Methods
                </label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {PAYMENT_METHODS.map((method) => (
                    <label
                      key={method}
                      className="flex items-center gap-2 p-3 border rounded-xl cursor-pointer hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        value={method}
                        {...register('paymentMethods')}
                        className="w-4 h-4 text-orange-600 rounded"
                      />
                      <span className="text-sm text-gray-700">{method}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                  <Wifi className="w-4 h-4" /> Amenities
                </label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {AMENITIES_LIST.map((amenity) => (
                    <label
                      key={amenity}
                      className="flex items-center gap-2 p-3 border rounded-xl cursor-pointer hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        value={amenity}
                        {...register('amenities')}
                        className="w-4 h-4 text-orange-600 rounded"
                      />
                      <span className="text-sm text-gray-700">{amenity}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'schedule' && (
            <div className="space-y-4 max-w-3xl">
              {/* Daily Store Opening Mode: Automatic Schedule vs Manual Daily Open */}
              <div className="p-4 bg-white border border-gray-200 rounded-2xl space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <Power className="w-4 h-4 text-emerald-600" />
                    Daily Store Opening Mode
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Choose whether your restaurant opens automatically every day on schedule, or
                    stays closed each morning until you manually press{' '}
                    <strong>Reopen Store Now</strong> in your dashboard. Updates apply immediately
                    without admin approval.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setValue('autoOpenEnabled', true, { shouldDirty: true })}
                    className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                      watchedAutoOpenEnabled !== false
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-900">
                        <CalendarClock className="w-4 h-4 text-emerald-600" />
                        Open Automatically Every Day
                      </span>
                      {watchedAutoOpenEnabled !== false && (
                        <span className="px-2 py-0.5 bg-emerald-600 text-white rounded-full text-[10px] font-bold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Follows your 7-day operating hours below automatically each day. You can still
                      close early anytime.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setValue('autoOpenEnabled', false, { shouldDirty: true })}
                    className={`text-left p-3.5 rounded-xl border-2 transition-all ${
                      watchedAutoOpenEnabled === false
                        ? 'border-orange-500 bg-orange-50/70'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-900">
                        <Power className="w-4 h-4 text-orange-600" />
                        Manual Open Each Day
                      </span>
                      {watchedAutoOpenEnabled === false && (
                        <span className="px-2 py-0.5 bg-orange-600 text-white rounded-full text-[10px] font-bold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-600">
                      Your store stays closed every new day until you press{' '}
                      <strong>Reopen Store Now</strong> in the Partner Portal header.
                    </p>
                  </button>
                </div>
              </div>

              <div className="bg-green-50 p-4 rounded-xl flex gap-3 text-green-800 text-sm border border-green-100">
                <Clock className="w-5 h-5 shrink-0 mt-0.5" />
                <p>
                  Configure both regular opening hours and your optional Nightly Rescue pickup
                  window for each day.
                </p>
              </div>
              {watchedOperatingHours.map((day, index) => (
                <div
                  key={day.day}
                  className="flex flex-wrap items-center gap-3 p-3 border rounded-xl hover:bg-gray-50"
                >
                  <div className="w-24 font-semibold text-sm text-gray-900">{day.day}</div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs text-gray-600">
                    <input
                      type="checkbox"
                      {...register(`operatingHours.${index}.isClosed`)}
                      className="w-4 h-4 rounded"
                    />
                    Closed
                  </label>

                  {!day.isClosed && (
                    <div className="flex flex-wrap items-center gap-4 ml-auto text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-gray-500">Regular:</span>
                        <input
                          type="time"
                          {...register(`operatingHours.${index}.openTime`)}
                          className="p-1.5 border rounded-lg"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          {...register(`operatingHours.${index}.closeTime`)}
                          className="p-1.5 border rounded-lg"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-green-700 font-medium">Rescue:</span>
                        <input
                          type="time"
                          {...register(`operatingHours.${index}.rescueStartTime`)}
                          className="p-1.5 border border-green-200 rounded-lg bg-green-50/50"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          {...register(`operatingHours.${index}.rescueEndTime`)}
                          className="p-1.5 border border-green-200 rounded-lg bg-green-50/50"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="px-6 py-3 text-gray-600 hover:bg-gray-100 rounded-xl font-medium text-sm"
          >
            Reset
          </button>
          <button
            type="submit"
            disabled={isSaving || !isDirty}
            className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-xl font-bold text-sm hover:shadow-lg transition-all disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isChangesRequested ? 'Resubmit Changes' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
