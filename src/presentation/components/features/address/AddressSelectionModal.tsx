'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, X, Plus, Check, Home, Briefcase, Loader2, Navigation, LogIn } from 'lucide-react';
import type { Address } from '@/types/address';
import { useAddressStore } from '@/presentation/stores/addressStore';
import Link from 'next/link';

interface AddressSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LABEL_ICONS: Record<string, React.ReactNode> = {
  Home: <Home className="w-5 h-5" />,
  Work: <Briefcase className="w-5 h-5" />,
  Other: <MapPin className="w-5 h-5" />,
};

export function AddressSelectionModal({ isOpen, onClose }: AddressSelectionModalProps) {
  const { selectedAddress, setSelectedAddress, detectLocation } = useAddressStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const fetchAddresses = async () => {
      try {
        setIsLoading(true);
        setIsUnauthenticated(false);
        const res = await fetch('/api/user/addresses');
        if (!active) return;
        if (res.status === 401) {
          setIsUnauthenticated(true);
          setAddresses([]);
          return;
        }
        const data = await res.json();
        if (data.success && Array.isArray(data.addresses)) {
          setAddresses(data.addresses);
        }
      } catch (error) {
        console.error('Failed to fetch addresses:', error);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchAddresses();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleSelect = (address: Address) => {
    setSelectedAddress(address);
    onClose();
  };

  const handleUseCurrentLocation = async () => {
    setIsDetecting(true);
    await detectLocation();
    setIsDetecting(false);
    onClose();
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
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">Select Delivery Address</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-3">
              {/* Detect Current GPS Location */}
              <button
                type="button"
                disabled={isDetecting}
                onClick={handleUseCurrentLocation}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-green-200 bg-green-50 text-green-700 font-medium text-sm hover:bg-green-100 transition-colors disabled:opacity-60"
              >
                {isDetecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Navigation className="w-4 h-4" />
                )}
                Use Current GPS Location
              </button>

              {isLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-green-500" />
                </div>
              ) : isUnauthenticated ? (
                <div className="text-center py-6 space-y-3">
                  <MapPin className="w-10 h-10 text-gray-300 mx-auto" />
                  <p className="text-sm text-gray-600">Sign in to access your saved delivery addresses.</p>
                  <Link
                    href="/login"
                    onClick={onClose}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    Sign In
                  </Link>
                </div>
              ) : addresses.length > 0 ? (
                <div className="space-y-2.5">
                  {addresses.map((address) => (
                    <button
                      type="button"
                      key={address.id}
                      onClick={() => handleSelect(address)}
                      className={`w-full text-left p-4 rounded-xl border-2 transition-all ${
                        selectedAddress?.id === address.id
                          ? 'border-green-500 bg-green-50'
                          : 'border-gray-100 hover:border-green-200'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`p-2 rounded-lg ${
                            selectedAddress?.id === address.id
                              ? 'bg-green-100 text-green-600'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {LABEL_ICONS[address.label] || <MapPin className="w-5 h-5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-900">{address.label}</span>
                              {address.isDefault && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 bg-green-100 text-green-700 rounded-full">
                                  Default
                                </span>
                              )}
                            </div>
                            {selectedAddress?.id === address.id && (
                              <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
                            )}
                          </div>
                          <p className="text-sm text-gray-700 line-clamp-1">
                            {address.street}
                            {address.apartment ? `, ${address.apartment}` : ''}
                          </p>
                          <p className="text-xs text-gray-400">
                            {[address.city, address.state, address.zipCode]
                              .filter(Boolean)
                              .join(', ')}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6">
                  <MapPin className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">No saved addresses yet</p>
                </div>
              )}
            </div>

            {/* Footer */}
            {!isUnauthenticated && (
              <div className="p-4 border-t border-gray-100 bg-gray-50">
                <Link
                  href="/profile?tab=addresses"
                  onClick={onClose}
                  className="flex items-center justify-center gap-2 w-full py-3 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-colors"
                >
                  <Plus className="w-5 h-5" />
                  Manage / Add Address
                </Link>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
