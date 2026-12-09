// Restaurant Information, Operating Hours & Amenities Modal
'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Clock,
  MapPin,
  Phone,
  Truck,
  ShoppingBag,
  CreditCard,
  Sparkles,
  ExternalLink,
  Moon,
} from 'lucide-react';

export interface OperatingHourEntry {
  dayOfWeek: string;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface RestaurantInfoDetails {
  name: string;
  description?: string;
  street?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  deliveryFee: number;
  minimumOrder: number;
  deliveryRadius?: number;
  rescueStartTime?: string | null;
  rescueEndTime?: string | null;
  paymentMethods?: string[];
  amenities?: string[];
  operatingHours?: OperatingHourEntry[];
}

interface RestaurantInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  restaurant: RestaurantInfoDetails;
}

const ORDERED_DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

function getTodayDayName(): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    weekday: 'long',
  })
    .format(new Date())
    .toUpperCase();
}

export function RestaurantInfoModal({ isOpen, onClose, restaurant }: RestaurantInfoModalProps) {
  const today = getTodayDayName();
  const hoursByDay = new Map(
    (restaurant.operatingHours ?? []).map((h) => [h.dayOfWeek.toUpperCase(), h])
  );

  const fullAddress = [restaurant.street, restaurant.city, restaurant.state, restaurant.zipCode]
    .filter(Boolean)
    .join(', ');

  const mapsUrl =
    restaurant.latitude && restaurant.longitude
      ? `https://www.google.com/maps/search/?api=1&query=${restaurant.latitude},${restaurant.longitude}`
      : fullAddress
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`
        : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[88vh] flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{restaurant.name}</h2>
                <p className="text-xs text-gray-500">Store Information &amp; Opening Hours</p>
              </div>
              <button
                type="button"
                aria-label="Close restaurant info"
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-6">
              {/* Address & Contact */}
              <div className="space-y-3">
                {fullAddress && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">{fullAddress}</p>
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-green-600 hover:underline mt-1"
                        >
                          View on Map
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {restaurant.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="w-5 h-5 text-green-600 flex-shrink-0" />
                    <a
                      href={`tel:${restaurant.phone}`}
                      className="text-sm font-medium text-gray-900 hover:text-green-600"
                    >
                      {restaurant.phone}
                    </a>
                  </div>
                )}
              </div>

              {/* Delivery Specs */}
              <div className="grid grid-cols-3 gap-2.5 bg-gray-50 p-3.5 rounded-xl text-center">
                <div>
                  <Truck className="w-4 h-4 text-gray-500 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Delivery Fee</p>
                  <p className="text-sm font-bold text-gray-900">
                    {restaurant.deliveryFee === 0 ? 'Free' : `₺${restaurant.deliveryFee.toFixed(2)}`}
                  </p>
                </div>
                <div>
                  <ShoppingBag className="w-4 h-4 text-gray-500 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Min. Order</p>
                  <p className="text-sm font-bold text-gray-900">
                    ₺{restaurant.minimumOrder.toFixed(2)}
                  </p>
                </div>
                <div>
                  <MapPin className="w-4 h-4 text-gray-500 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Radius</p>
                  <p className="text-sm font-bold text-gray-900">
                    {restaurant.deliveryRadius ?? 5} km
                  </p>
                </div>
              </div>

              {/* Operating Hours */}
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3">
                  <Clock className="w-4 h-4 text-green-600" />
                  Weekly Opening Hours
                </h3>
                {restaurant.operatingHours && restaurant.operatingHours.length > 0 ? (
                  <div className="space-y-1.5 text-sm">
                    {ORDERED_DAYS.map((day) => {
                      const entry = hoursByDay.get(day);
                      const isToday = day === today;
                      const label = day.charAt(0) + day.slice(1).toLowerCase();
                      return (
                        <div
                          key={day}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg ${
                            isToday ? 'bg-green-50 text-green-900 font-semibold' : 'text-gray-600'
                          }`}
                        >
                          <span>
                            {label}
                            {isToday && (
                              <span className="ml-2 text-[10px] uppercase tracking-wide bg-green-600 text-white px-1.5 py-0.5 rounded">
                                Today
                              </span>
                            )}
                          </span>
                          <span>
                            {!entry
                              ? 'Open'
                              : entry.isClosed
                                ? 'Closed'
                                : `${entry.openTime} – ${entry.closeTime}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">Open daily during standard business hours.</p>
                )}

                {restaurant.rescueStartTime && restaurant.rescueEndTime && (
                  <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-xl flex items-center gap-2.5 text-xs text-orange-900">
                    <Moon className="w-4 h-4 text-orange-600 flex-shrink-0" />
                    <span>
                      <strong>Nightly Rescue Window:</strong> {restaurant.rescueStartTime} –{' '}
                      {restaurant.rescueEndTime}
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Methods */}
              {restaurant.paymentMethods && restaurant.paymentMethods.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-2.5">
                    <CreditCard className="w-4 h-4 text-green-600" />
                    Accepted Payments
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {restaurant.paymentMethods.map((method) => (
                      <span
                        key={method}
                        className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-medium"
                      >
                        {method}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Amenities */}
              {restaurant.amenities && restaurant.amenities.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-2.5">
                    <Sparkles className="w-4 h-4 text-green-600" />
                    Features &amp; Amenities
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {restaurant.amenities.map((amenity) => (
                      <span
                        key={amenity}
                        className="px-3 py-1 bg-green-50 text-green-700 rounded-full text-xs font-medium"
                      >
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
