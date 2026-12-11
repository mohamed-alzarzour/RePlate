// Address Management Component with Mapbox / Nominatim Geocoding & Real PATCH API
'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  Home,
  Briefcase,
  X,
  Check,
  Loader2,
  Navigation,
  Search,
} from 'lucide-react';
import type { Address } from '@/types/address';
import { useAddressStore } from '@/presentation/stores/addressStore';

interface GeocodedResult {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  latitude: number;
  longitude: number;
  displayName: string;
}

const LABEL_ICONS: Record<string, React.ReactNode> = {
  Home: <Home className="w-5 h-5" />,
  Work: <Briefcase className="w-5 h-5" />,
  Other: <MapPin className="w-5 h-5" />,
};

async function reverseGeocode(lat: number, lng: number): Promise<GeocodedResult> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (token) {
    try {
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${encodeURIComponent(
          token
        )}&limit=1&types=address,neighborhood,locality,place`
      );
      if (res.ok) {
        const data = await res.json();
        const feature = data.features?.[0];
        if (feature) {
          const ctx: Array<{ id: string; text: string }> = feature.context || [];
          const findCtx = (prefix: string) =>
            ctx.find((c) => c.id.startsWith(prefix))?.text || '';
          const street = feature.address
            ? `${feature.text} ${feature.address}`
            : feature.text || feature.place_name;
          return {
            street,
            city: findCtx('place') || findCtx('district') || findCtx('region') || 'Karabük',
            state: findCtx('region') || findCtx('place') || '',
            zipCode: findCtx('postcode') || '',
            country: findCtx('country') || 'Turkey',
            latitude: lat,
            longitude: lng,
            displayName: feature.place_name || street,
          };
        }
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data?.address ?? {};
      const street =
        [addr.road, addr.house_number].filter(Boolean).join(' ') ||
        addr.neighbourhood ||
        addr.suburb ||
        data.display_name?.split(',')[0] ||
        `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      return {
        street,
        city: addr.city || addr.town || addr.province || addr.village || 'Karabük',
        state: addr.state || addr.province || '',
        zipCode: addr.postcode || '',
        country: addr.country || 'Turkey',
        latitude: lat,
        longitude: lng,
        displayName: data.display_name || street,
      };
    }
  } catch {
    // Fallback to coordinates
  }

  return {
    street: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    city: 'Karabük',
    state: 'Karabük',
    zipCode: '',
    country: 'Turkey',
    latitude: lat,
    longitude: lng,
    displayName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
  };
}

async function searchPlaces(query: string): Promise<GeocodedResult[]> {
  if (!query.trim() || query.trim().length < 3) return [];
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (token) {
    try {
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
          query.trim()
        )}.json?access_token=${encodeURIComponent(token)}&limit=5`
      );
      if (res.ok) {
        const data = await res.json();
        return (data.features || []).map(
          (f: {
            text?: string;
            address?: string;
            place_name?: string;
            center?: [number, number];
            context?: Array<{ id: string; text: string }>;
          }) => {
            const ctx = f.context || [];
            const findCtx = (prefix: string) =>
              ctx.find((c) => c.id.startsWith(prefix))?.text || '';
            const [lng, lat] = f.center || [0, 0];
            return {
              street: f.address ? `${f.text} ${f.address}` : f.text || f.place_name || '',
              city: findCtx('place') || findCtx('district') || findCtx('region') || '',
              state: findCtx('region') || '',
              zipCode: findCtx('postcode') || '',
              country: findCtx('country') || '',
              latitude: lat,
              longitude: lng,
              displayName: f.place_name || f.text || '',
            };
          }
        );
      }
    } catch {
      // Fallback below
    }
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(
        query.trim()
      )}`
    );
    if (res.ok) {
      const items = await res.json();
      return (items || []).map(
        (item: {
          lat: string;
          lon: string;
          display_name: string;
          address?: Record<string, string>;
        }) => {
          const addr = item.address ?? {};
          return {
            street:
              [addr.road, addr.house_number].filter(Boolean).join(' ') ||
              addr.neighbourhood ||
              addr.suburb ||
              item.display_name.split(',')[0],
            city: addr.city || addr.town || addr.municipality || addr.province || addr.county || '',
            state: addr.state || addr.province || '',
            zipCode: addr.postcode || '',
            country: addr.country || '',
            latitude: Number(item.lat) || 0,
            longitude: Number(item.lon) || 0,
            displayName: item.display_name,
          };
        }
      );
    }
  } catch {
    return [];
  }
  return [];
}

interface MapModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (result: GeocodedResult) => void;
  initialLat?: number;
  initialLng?: number;
}

function MapModal({ isOpen, onClose, onConfirm, initialLat, initialLng }: MapModalProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markerRef = useRef<mapboxgl.Marker | null>(null);
  const [selectedLocation, setSelectedLocation] = useState({
    lat: initialLat || 41.2061,
    lng: initialLng || 32.6204,
  });
  const [geocoded, setGeocoded] = useState<GeocodedResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodedResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasMapToken, setHasMapToken] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const startLat = initialLat || 41.2061;
    const startLng = initialLng || 32.6204;

    if (!mapContainerRef.current) return;
    let cancelled = false;

    const initMap = async () => {
      const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
      if (!token) {
        setHasMapToken(false);
        setIsLoading(false);
        return;
      }
      setHasMapToken(true);
      try {
        const mapboxgl = (await import('mapbox-gl')).default;
        if (cancelled || !mapContainerRef.current) return;

        mapboxgl.accessToken = token;
        const map = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [startLng, startLat],
          zoom: 15,
        });

        map.on('load', () => {
          if (!cancelled) setIsLoading(false);
        });

        const marker = new mapboxgl.Marker({ color: '#22c55e', draggable: true })
          .setLngLat([startLng, startLat])
          .addTo(map);

        marker.on('dragend', () => {
          const lngLat = marker.getLngLat();
          setSelectedLocation({ lat: lngLat.lat, lng: lngLat.lng });
        });

        map.on('click', (e) => {
          marker.setLngLat(e.lngLat);
          setSelectedLocation({ lat: e.lngLat.lat, lng: e.lngLat.lng });
        });

        mapRef.current = map;
        markerRef.current = marker;
      } catch (error) {
        console.error('Error initializing map:', error);
        if (!cancelled) setIsLoading(false);
      }
    };

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [isOpen, initialLat, initialLng]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    reverseGeocode(selectedLocation.lat, selectedLocation.lng).then((res) => {
      if (active) setGeocoded(res);
    });
    return () => {
      active = false;
    };
  }, [isOpen, selectedLocation]);

  useEffect(() => {
    if (!isOpen || searchQuery.trim().length < 3) {
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const results = await searchPlaces(searchQuery);
      if (active) setSuggestions(results);
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, searchQuery]);

  const visibleSuggestions = searchQuery.trim().length >= 3 ? suggestions : [];

  const handleSelectSuggestion = (item: GeocodedResult) => {
    setSelectedLocation({ lat: item.latitude, lng: item.longitude });
    setGeocoded(item);
    setSuggestions([]);
    setSearchQuery(item.displayName);
    markerRef.current?.setLngLat([item.longitude, item.latitude]);
    mapRef.current?.flyTo({ center: [item.longitude, item.latitude], zoom: 16 });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setSelectedLocation({ lat: latitude, lng: longitude });
        markerRef.current?.setLngLat([longitude, latitude]);
        mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 15 });
      },
      (error) => console.warn('Geolocation error:', error)
    );
  };

  const handleConfirm = () => {
    if (geocoded) {
      onConfirm(geocoded);
    } else {
      onConfirm({
        street: `${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lng.toFixed(4)}`,
        city: 'Karabük',
        state: 'Karabük',
        zipCode: '',
        country: 'Turkey',
        latitude: selectedLocation.lat,
        longitude: selectedLocation.lng,
        displayName: '',
      });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">Pin Your Location</h3>
              <button
                type="button"
                aria-label="Close map"
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Address Search Autocomplete */}
            <div className="p-4 pb-2 relative">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search street, district, or city worldwide..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent"
                />
              </div>
              {visibleSuggestions.length > 0 && (
                <div className="absolute left-4 right-4 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto">
                  {visibleSuggestions.map((s, i) => (
                    <button
                      type="button"
                      key={`${s.latitude}-${s.longitude}-${i}`}
                      onClick={() => handleSelectSuggestion(s)}
                      className="w-full text-left px-3.5 py-2.5 text-sm hover:bg-green-50 border-b border-gray-50 last:border-b-0 flex items-start gap-2"
                    >
                      <MapPin className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                      <span className="text-gray-700 line-clamp-2">{s.displayName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Map Container */}
            <div className="relative h-72 mx-4 rounded-xl overflow-hidden bg-gray-100">
              {isLoading && (
                <div className="absolute inset-0 bg-gray-100 flex items-center justify-center z-10">
                  <Loader2 className="w-8 h-8 text-green-500 animate-spin" />
                </div>
              )}
              {!hasMapToken ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 bg-gradient-to-br from-green-50 to-emerald-50">
                  <MapPin className="w-10 h-10 text-green-600 mb-2" />
                  <p className="font-semibold text-gray-800">Address Lookup Ready</p>
                  <p className="text-xs text-gray-500 max-w-sm mt-1">
                    Search your street above or tap &ldquo;Use Current Location&rdquo; below to auto-fill coordinates.
                  </p>
                </div>
              ) : (
                <div ref={mapContainerRef} className="w-full h-full" />
              )}

              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="absolute bottom-3 left-3 flex items-center gap-2 px-3.5 py-2 bg-white shadow-lg rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Navigation className="w-4 h-4 text-green-600" />
                Use Current Location
              </button>
            </div>

            {/* Resolved Address Preview */}
            <div className="p-4">
              <p className="text-xs font-medium text-gray-500 mb-1">Selected Location</p>
              <p className="text-sm font-medium text-gray-900 bg-gray-50 px-3.5 py-2.5 rounded-xl border border-gray-100">
                {geocoded
                  ? `${geocoded.street}, ${geocoded.city}${geocoded.state ? `, ${geocoded.state}` : ''} (${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lng.toFixed(4)})`
                  : 'Resolving address...'}
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-3 p-4 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 px-4 py-3 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Confirm Location
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface AddressFormValues {
  label: string;
  street: string;
  apartment: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

const EMPTY_FORM: AddressFormValues = {
  label: 'Home',
  street: '',
  apartment: '',
  city: '',
  state: '',
  zipCode: '',
  country: 'Turkey',
  latitude: 0,
  longitude: 0,
  isDefault: false,
};

interface AddressFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (address: AddressFormValues, editingId?: string) => Promise<void>;
  editingAddress?: Address | null;
}

function buildInitialForm(editingAddress?: Address | null): AddressFormValues {
  if (!editingAddress) return EMPTY_FORM;
  return {
    label: editingAddress.label,
    street: editingAddress.street,
    apartment: editingAddress.apartment || '',
    city: editingAddress.city,
    state: editingAddress.state,
    zipCode: editingAddress.zipCode,
    country: editingAddress.country || 'Turkey',
    latitude: editingAddress.latitude,
    longitude: editingAddress.longitude,
    isDefault: editingAddress.isDefault,
  };
}

function AddressFormModal({ isOpen, onClose, onSave, editingAddress }: AddressFormModalProps) {
  const [formData, setFormData] = useState<AddressFormValues>(() =>
    buildInitialForm(editingAddress)
  );
  const [showMapModal, setShowMapModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleMapConfirm = (result: GeocodedResult) => {
    setFormError(null);
    setFormData((prev) => ({
      ...prev,
      street: result.street || prev.street,
      city: result.city || prev.city,
      state: result.state || prev.state,
      zipCode: result.zipCode || prev.zipCode,
      country: result.country || prev.country || 'Turkey',
      latitude: result.latitude,
      longitude: result.longitude,
    }));
    setShowMapModal(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);
    try {
      let payload = formData;
      const isNullIsland =
        Math.abs(payload.latitude) < 0.0001 && Math.abs(payload.longitude) < 0.0001;

      if (isNullIsland) {
        const query = [payload.street, payload.city, payload.country].filter(Boolean).join(', ');
        const matches = await searchPlaces(query);
        const validMatch = matches.find(
          (m) => !(Math.abs(m.latitude) < 0.0001 && Math.abs(m.longitude) < 0.0001)
        );
        if (validMatch) {
          payload = {
            ...payload,
            latitude: validMatch.latitude,
            longitude: validMatch.longitude,
          };
          setFormData(payload);
        } else {
          setFormError(
            'Please pin or search your delivery location on the map before saving so distance and delivery fees calculate accurately.'
          );
          return;
        }
      }

      await onSave(payload, editingAddress?.id);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save address');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={onClose}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden max-h-[92vh] overflow-y-auto"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-100 sticky top-0 bg-white z-10">
                <h3 className="text-lg font-bold text-gray-900">
                  {editingAddress ? 'Edit Address' : 'Add New Address'}
                </h3>
                <button
                  type="button"
                  aria-label="Close form"
                  onClick={onClose}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                {formError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
                    {formError}
                  </div>
                )}

                {/* Label Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Label</label>
                  <div className="flex gap-2">
                    {['Home', 'Work', 'Other'].map((label) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, label }))}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-sm font-medium transition-colors ${
                          formData.label === label
                            ? 'bg-green-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {LABEL_ICONS[label]}
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pin on Map Button */}
                <button
                  type="button"
                  onClick={() => setShowMapModal(true)}
                  className="w-full p-3.5 border-2 border-dashed border-gray-200 rounded-xl hover:border-green-400 transition-colors flex items-center justify-center gap-2 text-sm font-medium text-gray-600 hover:text-green-600"
                >
                  <MapPin className="w-4 h-4" />
                  {formData.latitude ? 'Update Pin / Search Location' : 'Pin or Search Location on Map'}
                </button>

                {/* Street */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={formData.street}
                    onChange={(e) => setFormData((prev) => ({ ...prev, street: e.target.value }))}
                    placeholder="Cumhuriyet Cad. No: 12"
                    required
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>

                {/* Apartment / Floor / Door */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Apartment / Floor / Door <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={formData.apartment}
                    onChange={(e) => setFormData((prev) => ({ ...prev, apartment: e.target.value }))}
                    placeholder="Kat 3, Daire 8"
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>

                {/* City & State */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                      placeholder="Karabük"
                      required
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Province / District
                    </label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => setFormData((prev) => ({ ...prev, state: e.target.value }))}
                      placeholder="Merkez"
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>

                {/* Zip & Country */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Zip Code</label>
                    <input
                      type="text"
                      value={formData.zipCode}
                      onChange={(e) => setFormData((prev) => ({ ...prev, zipCode: e.target.value }))}
                      placeholder="78050"
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                    <input
                      type="text"
                      value={formData.country}
                      onChange={(e) => setFormData((prev) => ({ ...prev, country: e.target.value }))}
                      placeholder="Turkey"
                      required
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>

                {/* Default Toggle */}
                <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isDefault}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, isDefault: e.target.checked }))
                    }
                    className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                  />
                  <span className="text-sm text-gray-700">Set as default delivery address</span>
                </label>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="flex-1 px-4 py-3 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Check className="w-5 h-5" />
                    )}
                    {editingAddress ? 'Update' : 'Save'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <MapModal
        key={`${showMapModal ? 'open' : 'closed'}-${formData.latitude}-${formData.longitude}`}
        isOpen={showMapModal}
        onClose={() => setShowMapModal(false)}
        onConfirm={handleMapConfirm}
        initialLat={formData.latitude || undefined}
        initialLng={formData.longitude || undefined}
      />
    </>
  );
}

export function SavedAddresses() {
  const { selectedAddress, setSelectedAddress } = useAddressStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const fetchAddresses = useCallback(async () => {
    try {
      const res = await fetch('/api/user/addresses');
      const data = await res.json();
      if (data.success && Array.isArray(data.addresses)) {
        setAddresses(data.addresses);
      }
    } catch (error) {
      console.error('Failed to fetch addresses', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/user/addresses')
      .then((res) => res.json())
      .then((data) => {
        if (active && data.success && Array.isArray(data.addresses)) {
          setAddresses(data.addresses);
        }
      })
      .catch((error) => {
        console.error('Failed to fetch addresses', error);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (addressData: AddressFormValues, editingId?: string) => {
    setStatusMessage(null);
    const res = await fetch('/api/user/addresses', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editingId ? { id: editingId, ...addressData } : addressData),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMessage({ type: 'error', text: data.error || 'Failed to save address' });
      throw new Error(data.error || 'Failed to save address');
    }

    await fetchAddresses();
    setEditingAddress(null);

    if (data.address && (data.address.isDefault || selectedAddress?.id === data.address.id)) {
      setSelectedAddress(data.address);
    }
    setStatusMessage({
      type: 'success',
      text: editingId ? 'Address updated successfully.' : 'Address added successfully.',
    });
  };

  const handleEdit = (address: Address) => {
    setEditingAddress(address);
    setIsFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/user/addresses?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: 'Failed to delete address' });
        return;
      }
      const remaining = addresses.filter((a) => a.id !== id);
      setAddresses(remaining);
      setDeleteConfirm(null);
      if (selectedAddress?.id === id) {
        setSelectedAddress(remaining.find((a) => a.isDefault) || remaining[0] || null);
      }
    } catch (error) {
      console.error('Delete address error', error);
      setStatusMessage({ type: 'error', text: 'Failed to delete address' });
    }
  };

  const handleSetDefault = async (id: string) => {
    setStatusMessage(null);
    try {
      const res = await fetch('/api/user/addresses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isDefault: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'Failed to set default address' });
        return;
      }
      setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
      if (data.address) {
        setSelectedAddress(data.address);
      }
    } catch (error) {
      console.error('Set default error', error);
      setStatusMessage({ type: 'error', text: 'Failed to set default address' });
    }
  };

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-green-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Saved Addresses</h2>
          <p className="text-gray-500">Manage your delivery addresses</p>
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            setEditingAddress(null);
            setIsFormOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add Address
        </motion.button>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl text-sm font-medium ${
            statusMessage.type === 'error'
              ? 'bg-red-50 border border-red-200 text-red-700'
              : 'bg-green-50 border border-green-200 text-green-700'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Address List */}
      <div className="space-y-4">
        {addresses.map((address) => (
          <motion.div
            key={address.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`bg-white rounded-2xl shadow-sm border-2 p-4 ${
              address.isDefault ? 'border-green-500' : 'border-gray-100'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-4">
                <div
                  className={`p-3 rounded-xl ${
                    address.isDefault ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {LABEL_ICONS[address.label] || LABEL_ICONS.Other}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold text-gray-900">{address.label}</h3>
                    {address.isDefault && (
                      <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full font-medium">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-gray-700">
                    {address.street}
                    {address.apartment ? `, ${address.apartment}` : ''}
                  </p>
                  <p className="text-gray-500 text-sm">
                    {[address.city, address.state, address.zipCode, address.country]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!address.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(address.id)}
                    className="px-3 py-1 text-sm text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Edit ${address.label}`}
                  onClick={() => handleEdit(address)}
                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                {deleteConfirm === address.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Confirm delete"
                      onClick={() => handleDelete(address.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel delete"
                      onClick={() => setDeleteConfirm(null)}
                      className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${address.label}`}
                    onClick={() => setDeleteConfirm(address.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        ))}

        {addresses.length === 0 && (
          <div className="text-center py-12 bg-gray-50 rounded-2xl">
            <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No saved addresses yet</p>
            <button
              type="button"
              onClick={() => {
                setEditingAddress(null);
                setIsFormOpen(true);
              }}
              className="mt-4 text-green-600 font-medium hover:underline"
            >
              Add your first address
            </button>
          </div>
        )}
      </div>

      <AddressFormModal
        key={editingAddress?.id ?? (isFormOpen ? 'new' : 'closed')}
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingAddress(null);
        }}
        onSave={handleSave}
        editingAddress={editingAddress}
      />
    </div>
  );
}
