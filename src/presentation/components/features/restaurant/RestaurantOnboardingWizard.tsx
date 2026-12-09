'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Store,
  MapPin,
  Clock,
  Image as ImageIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LocateFixed,
  AlertCircle,
  X,
} from 'lucide-react';
import { DualImageInput } from '../../common/DualImageInput';

interface OnboardingResultRestaurant {
  id: string;
  name: string;
}

interface RestaurantOnboardingWizardProps {
  onSuccess: (restaurant: OnboardingResultRestaurant) => void;
  onCancel?: () => void;
  isModal?: boolean;
}

const TURKISH_CITIES: Record<string, { lat: number; lng: number; zip: string }> = {
  Karabük: { lat: 41.2061, lng: 32.6204, zip: '78000' },
  Safranbolu: { lat: 41.2508, lng: 32.6942, zip: '78600' },
  Istanbul: { lat: 41.0082, lng: 28.9784, zip: '34000' },
  Ankara: { lat: 39.9334, lng: 32.8597, zip: '06000' },
  Izmir: { lat: 38.4237, lng: 27.1428, zip: '35000' },
  Bursa: { lat: 40.1885, lng: 29.061, zip: '16000' },
  Antalya: { lat: 36.8969, lng: 30.7133, zip: '07000' },
  Gaziantep: { lat: 37.0662, lng: 37.3833, zip: '27000' },
  Konya: { lat: 37.8746, lng: 32.4932, zip: '42000' },
};

const CUISINE_CHOICES = [
  'TURKISH',
  'BBQ',
  'PIZZA',
  'BURGERS',
  'FAST_FOOD',
  'DESSERTS',
  'BAKERY',
  'HEALTHY',
  'BREAKFAST',
  'MEDITERRANEAN',
  'ITALIAN',
  'SUSHI',
  'COFFEE',
  'VEGAN',
  'SEAFOOD',
  'CHICKEN',
];

const DEFAULT_HOURS = [
  { day: 'Monday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Tuesday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Wednesday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Thursday', openTime: '09:00', closeTime: '23:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Friday', openTime: '09:00', closeTime: '23:30', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Saturday', openTime: '10:00', closeTime: '23:30', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
  { day: 'Sunday', openTime: '10:00', closeTime: '22:00', isClosed: false, rescueStartTime: '21:00', rescueEndTime: '02:00' },
];

const STEPS = [
  { id: 1, title: 'Business Info', icon: Store },
  { id: 2, title: 'Address & Pin', icon: MapPin },
  { id: 3, title: 'Hours & Delivery', icon: Clock },
  { id: 4, title: 'Branding & Submit', icon: ImageIcon },
];

export function RestaurantOnboardingWizard({
  onSuccess,
  onCancel,
  isModal = false,
}: RestaurantOnboardingWizardProps) {
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Step 1
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [cuisineTypes, setCuisineTypes] = useState<string[]>(['TURKISH']);

  // Step 2
  const [city, setCity] = useState('Karabük');
  const [address, setAddress] = useState('');
  const [buildingNo, setBuildingNo] = useState('');
  const [floor, setFloor] = useState('');
  const [suite, setSuite] = useState('');
  const [zipCode, setZipCode] = useState('78000');
  const [latitude, setLatitude] = useState(41.2061);
  const [longitude, setLongitude] = useState(32.6204);

  // Step 3
  const [deliveryFee, setDeliveryFee] = useState(15);
  const [minimumOrderAmount, setMinimumOrderAmount] = useState(80);
  const [estimatedPrepTime, setEstimatedPrepTime] = useState(30);
  const [deliveryRadius, setDeliveryRadius] = useState(10);
  const [operatingHours, setOperatingHours] = useState(DEFAULT_HOURS);

  // Step 4
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [coverImage, setCoverImage] = useState<string | null>(null);

  const toggleCuisine = (c: string) => {
    setCuisineTypes((prev) =>
      prev.includes(c) ? prev.filter((item) => item !== c) : [...prev, c]
    );
  };

  const handleCitySelect = (nextCity: string) => {
    setCity(nextCity);
    const preset = TURKISH_CITIES[nextCity];
    if (preset) {
      setLatitude(preset.lat);
      setLongitude(preset.lng);
      setZipCode(preset.zip);
    }
  };

  const handleGeocodeAddress = async () => {
    if (!address.trim()) {
      setError('Enter a street address before looking up coordinates.');
      return;
    }
    setIsLocating(true);
    setError(null);
    try {
      const q = encodeURIComponent(`${address}, ${city}, Turkey`);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`
      );
      if (res.ok) {
        const results = (await res.json()) as Array<{ lat?: string; lon?: string }>;
        if (results[0]?.lat && results[0]?.lon) {
          setLatitude(Number(Number(results[0].lat).toFixed(6)));
          setLongitude(Number(Number(results[0].lon).toFixed(6)));
        } else {
          setError('Could not pinpoint exact street — city center coordinates kept.');
        }
      }
    } catch {
      setError('Geocoding unavailable right now — city center coordinates kept.');
    } finally {
      setIsLocating(false);
    }
  };

  const validateStep = (targetStep: number): boolean => {
    setError(null);
    if (targetStep === 1) {
      if (name.trim().length < 2) {
        setError('Please enter your restaurant name (at least 2 characters).');
        return false;
      }
      if (cuisineTypes.length === 0) {
        setError('Please choose at least one cuisine type.');
        return false;
      }
    }
    if (targetStep === 2) {
      if (address.trim().length < 3) {
        setError('Please enter a valid street address.');
        return false;
      }
      if (!city.trim()) {
        setError('Please select your city.');
        return false;
      }
    }
    if (targetStep === 3) {
      if (deliveryFee < 0 || minimumOrderAmount < 0 || estimatedPrepTime < 10) {
        setError('Check delivery fee, minimum order, and prep time values.');
        return false;
      }
    }
    return true;
  };

  const nextStep = () => {
    if (validateStep(step)) {
      setStep((s) => Math.min(4, s + 1));
    }
  };

  const handleSubmit = async () => {
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/restaurant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          cuisineTypes,
          address: address.trim(),
          buildingNo: buildingNo.trim() || undefined,
          floor: floor.trim() || undefined,
          suite: suite.trim() || undefined,
          city,
          state: city,
          zipCode: zipCode.trim() || '78000',
          country: 'Turkey',
          latitude,
          longitude,
          deliveryFee,
          minimumOrderAmount,
          estimatedPrepTime,
          deliveryRadius,
          imageUrl,
          coverImage,
          operatingHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to register restaurant');
      }
      onSuccess(data.restaurant);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create restaurant');
    } finally {
      setIsSubmitting(false);
    }
  };

  const card = (
    <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-3xl overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 to-red-500 p-6 text-white flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Partner Restaurant Onboarding</h1>
          <p className="text-sm text-white/85">
            Complete 4 quick steps to submit your branch for Admin approval
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close wizard"
            className="p-2 hover:bg-white/20 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Stepper */}
      <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 grid grid-cols-4 gap-2">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const isCompleted = step > s.id;
          const isCurrent = step === s.id;
          return (
            <div key={s.id} className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  isCompleted
                    ? 'bg-green-500 text-white'
                    : isCurrent
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-200 text-gray-500'
                }`}
              >
                {isCompleted ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </div>
              <span
                className={`text-xs font-semibold hidden sm:inline ${
                  isCurrent ? 'text-gray-900' : 'text-gray-500'
                }`}
              >
                {s.title}
              </span>
            </div>
          );
        })}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mx-6 mt-5 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Body */}
      <div className="p-6 max-h-[65vh] overflow-y-auto">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Restaurant Name *
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Safranbolu Ocakbaşı"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+90 532 000 0000"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kitchen@yourrestaurant.com"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  About Your Kitchen
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your signature dishes, preparation style, and Nightly Rescue commitment..."
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cuisine Types * ({cuisineTypes.length} selected)
                </label>
                <div className="flex flex-wrap gap-2">
                  {CUISINE_CHOICES.map((c) => {
                    const active = cuisineTypes.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleCuisine(c)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-orange-300'
                        }`}
                      >
                        {c.replace(/_/g, ' ')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-4"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City *</label>
                  <select
                    value={city}
                    onChange={(e) => handleCitySelect(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl bg-white focus:ring-2 focus:ring-orange-500 outline-none"
                  >
                    {Object.keys(TURKISH_CITIES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Postal Code
                  </label>
                  <input
                    value={zipCode}
                    onChange={(e) => setZipCode(e.target.value)}
                    placeholder="78000"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Street Address *
                </label>
                <div className="flex gap-2">
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g., 100. Yıl Mah. Atatürk Bulvarı"
                    className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleGeocodeAddress}
                    disabled={isLocating}
                    className="px-3 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-gray-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isLocating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LocateFixed className="w-4 h-4" />
                    )}
                    Pin GPS
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Building No</label>
                  <input
                    value={buildingNo}
                    onChange={(e) => setBuildingNo(e.target.value)}
                    placeholder="14A"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Floor</label>
                  <input
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    placeholder="Ground"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Unit / Suite</label>
                  <input
                    value={suite}
                    onChange={(e) => setSuite(e.target.value)}
                    placeholder="2"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={latitude}
                    onChange={(e) => setLatitude(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={longitude}
                    onChange={(e) => setLongitude(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-5"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Delivery Fee (₺)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Min Order (₺)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minimumOrderAmount}
                    onChange={(e) => setMinimumOrderAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Prep Time (min)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={estimatedPrepTime}
                    onChange={(e) => setEstimatedPrepTime(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Radius (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={deliveryRadius}
                    onChange={(e) => setDeliveryRadius(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-800">Weekly Schedule</h3>
                {operatingHours.map((h, idx) => (
                  <div
                    key={h.day}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-gray-200 rounded-xl text-sm"
                  >
                    <span className="w-24 font-medium text-gray-800">{h.day}</span>
                    <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={h.isClosed}
                        onChange={(e) =>
                          setOperatingHours((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, isClosed: e.target.checked } : row
                            )
                          )
                        }
                      />
                      Closed
                    </label>
                    {!h.isClosed && (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={h.openTime}
                          onChange={(e) =>
                            setOperatingHours((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, openTime: e.target.value } : row
                              )
                            )
                          }
                          className="px-2 py-1 border rounded-lg text-xs"
                        />
                        <span className="text-gray-400">–</span>
                        <input
                          type="time"
                          value={h.closeTime}
                          onChange={(e) =>
                            setOperatingHours((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, closeTime: e.target.value } : row
                              )
                            )
                          }
                          className="px-2 py-1 border rounded-lg text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-5"
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <DualImageInput
                  label="Restaurant Logo (optional)"
                  value={imageUrl}
                  onChange={setImageUrl}
                  endpoint="restaurantBanner"
                />
                <DualImageInput
                  label="Storefront Cover Banner (optional)"
                  value={coverImage}
                  onChange={setCoverImage}
                  endpoint="restaurantBanner"
                />
              </div>

              <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 text-sm space-y-1.5">
                <h4 className="font-bold text-orange-900">Submission Summary</h4>
                <p className="text-orange-800">
                  <strong>{name}</strong> — {city} ({address})
                </p>
                <p className="text-orange-700 text-xs">
                  Cuisines: {cuisineTypes.join(', ')} • Delivery: ₺{deliveryFee} • Min Order: ₺
                  {minimumOrderAmount} • Prep: {estimatedPrepTime} min
                </p>
                <p className="text-xs text-orange-700 pt-1">
                  After submission, your branch enters <strong>Pending Admin Review</strong>. You
                  can immediately start preparing your menu while an administrator verifies your
                  listing.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Navigation */}
      <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
        <button
          type="button"
          onClick={() => (step === 1 ? onCancel?.() : setStep((s) => s - 1))}
          disabled={step === 1 && !onCancel}
          className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" />
          {step === 1 ? 'Cancel' : 'Back'}
        </button>

        {step < 4 ? (
          <button
            type="button"
            onClick={nextStep}
            className="px-6 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 inline-flex items-center gap-1.5"
          >
            Continue
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 text-white text-sm font-bold rounded-xl hover:from-orange-600 hover:to-red-600 inline-flex items-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            Submit for Admin Approval
          </button>
        )}
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        {card}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4 py-10">
      {card}
    </div>
  );
}
