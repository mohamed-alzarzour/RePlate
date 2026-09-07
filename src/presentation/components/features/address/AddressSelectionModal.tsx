'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, X, Plus, Check, Home, Briefcase, Loader2 } from 'lucide-react';
import { Address } from '@/types/address';
import { useAddressStore } from '@/presentation/stores/addressStore';
import Link from 'next/link';

interface AddressSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LABEL_ICONS: Record<string, React.ReactNode> = {
  'Home': <Home className="w-5 h-5" />,
  'Work': <Briefcase className="w-5 h-5" />,
  'Other': <MapPin className="w-5 h-5" />,
};

export function AddressSelectionModal({ isOpen, onClose }: AddressSelectionModalProps) {
  const { selectedAddress, setSelectedAddress } = useAddressStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isOpen) {
      const fetchAddresses = async () => {
        try {
          setIsLoading(true);
          const res = await fetch('/api/user/addresses');
          const data = await res.json();
          if (data.success) {
            setAddresses(data.addresses);
          }
        } catch (error) {
          console.error('Failed to fetch addresses:', error);
        } finally {
          setIsLoading(false);
        }
      };
      fetchAddresses();
    }
  }, [isOpen]);

  const handleSelect = (address: Address) => {
    setSelectedAddress(address);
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
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">Select Delivery Address</h3>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 max-h-[60vh] overflow-y-auto">
              {isLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-green-500" />
                </div>
              ) : addresses.length > 0 ? (
                <div className="space-y-3">
                  {addresses.map((address) => (
                    <button
                      key={address.id}
                      onClick={() => handleSelect(address)}
                      className={`w-full text-left p-4 rounded-xl border-2 transition-all ${
                        selectedAddress?.id === address.id
                          ? 'border-green-500 bg-green-50'
                          : 'border-gray-100 hover:border-green-200'
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <div className={`p-2 rounded-lg ${
                          selectedAddress?.id === address.id ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {LABEL_ICONS[address.label] || <MapPin className="w-5 h-5" />}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-gray-900">{address.label}</span>
                            {selectedAddress?.id === address.id && (
                              <Check className="w-5 h-5 text-green-600" />
                            )}
                          </div>
                          <p className="text-sm text-gray-600 line-clamp-1">{address.street}</p>
                          <p className="text-xs text-gray-400">
                            {address.city}, {address.state}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500 mb-4">No saved addresses found</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-gray-100 bg-gray-50">
              <Link
                href="/profile?tab=addresses"
                onClick={onClose}
                className="flex items-center justify-center gap-2 w-full py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
                >
                <Plus className="w-5 h-5" />
                Add New Address
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
