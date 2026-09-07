// Shopping Cart Page
'use client';

import { useState, useMemo } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShoppingBag, 
  Plus, 
  Minus, 
  Trash2, 
  ChevronLeft, 
  Store,
  CreditCard,
  Truck,
  Clock,
  AlertCircle,
  Loader2,
  Check,
  MapPin,
  Leaf,
  DollarSign
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/presentation/stores/cartStore';

export default function CartPage() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, clearCart } = useCartStore();
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [orderNumbers, setOrderNumbers] = useState<string[]>([]);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState({
    id: '1',
    label: 'Home',
    address: 'Yenicami Mahallesi, 100. Yıl Caddesi No: 15, Karabük'
  });

  // Same addresses as SavedAddresses component
  const savedAddresses = [
    { id: '1', label: 'Home', address: 'Yenicami Mahallesi, 100. Yıl Caddesi No: 15, Karabük', isDefault: true },
    { id: '2', label: 'Work', address: 'Üniversite Caddesi, Karabük Üniversitesi, Karabük', isDefault: false },
  ];

  // Group items by restaurant
  const groupedItems = useMemo(() => {
    const grouped: Record<string, {
      restaurantId: string;
      restaurantName: string;
      items: typeof items;
      subtotal: number;
    }> = {};

    items.forEach(item => {
      if (!grouped[item.restaurantId]) {
        grouped[item.restaurantId] = {
          restaurantId: item.restaurantId,
          restaurantName: item.name.split(' - ')[0] || 'Restaurant', // Fallback name
          items: [],
          subtotal: 0,
        };
      }
      grouped[item.restaurantId].items.push(item);
      grouped[item.restaurantId].subtotal += item.price * item.quantity;
    });

    return Object.values(grouped);
  }, [items]);

  // Calculate totals
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = groupedItems.length * 10; // ₺10 per restaurant
  const serviceFee = subtotal * 0.05; // 5% service fee
  const total = subtotal + deliveryFee + serviceFee;

  // Handle checkout
  const handleCheckout = async () => {
    if (items.length === 0) return;

    setIsCheckingOut(true);
    setCheckoutError(null);

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map(item => ({
            menuItemId: item.menuItemId,
            restaurantId: item.restaurantId,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            specialInstructions: item.specialInstructions,
          })),
          deliveryAddress: selectedAddress.address, // Use selected address
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Checkout failed');
      }

      // Success - show confirmation
      setOrderNumbers(data.orderNumbers || []);
      setCheckoutSuccess(true);
      clearCart();

    } catch (error) {
      console.error('Checkout error:', error);
      setCheckoutError(error instanceof Error ? error.message : 'Checkout failed');
    } finally {
      setIsCheckingOut(false);
    }
  };

  // Success state
  if (checkoutSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center"
        >
          <div className="w-20 h-20 bg-green-100 rounded-full mx-auto mb-6 flex items-center justify-center">
            <Check className="w-10 h-10 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Order Placed!</h1>
          <p className="text-gray-500 mb-6">
            {orderNumbers.length > 1 
              ? `Your order has been split into ${orderNumbers.length} separate orders for faster delivery.`
              : 'Your order is being prepared.'}
          </p>
          
          {orderNumbers.length > 0 && (
            <div className="bg-gray-50 rounded-xl p-4 mb-6">
              <p className="text-sm text-gray-500 mb-2">Order Number(s):</p>
              {orderNumbers.map((num, i) => (
                <p key={i} className="font-mono text-lg font-bold text-gray-900">#{num}</p>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <Link
              href="/profile/orders"
              className="px-6 py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
            >
              Track Your Order
            </Link>
            <Link
              href="/"
              className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl font-medium hover:bg-gray-200 transition-colors"
            >
              Continue Shopping
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  // Empty cart
  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-24 h-24 bg-gray-100 rounded-full mx-auto mb-6 flex items-center justify-center">
            <ShoppingBag className="w-12 h-12 text-gray-400" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Your cart is empty</h1>
          <p className="text-gray-500 mb-6">Add some delicious food to get started!</p>
          <Link
            href="/search"
            className="inline-flex items-center gap-2 px-6 py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
          >
            Browse Restaurants
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => router.back()}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Your Cart</h1>
              <p className="text-sm text-gray-500">{items.length} item(s)</p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-6">
            {/* Multi-restaurant warning */}
            {groupedItems.length > 1 && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-amber-800">Multiple Restaurants</p>
                  <p className="text-sm text-amber-600">
                    Your cart has items from {groupedItems.length} restaurants. 
                    They will be processed as separate orders for faster delivery.
                  </p>
                </div>
              </motion.div>
            )}

            {/* Items grouped by restaurant */}
            {groupedItems.map((group, groupIndex) => (
              <motion.div
                key={group.restaurantId}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: groupIndex * 0.1 }}
                className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
              >
                {/* Restaurant Header */}
                <div className="p-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                    <Store className="w-5 h-5 text-green-600" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-gray-900">Order {groupIndex + 1}</h3>
                    <p className="text-sm text-gray-500">Restaurant #{group.restaurantId.slice(0, 8)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-500">Subtotal</p>
                    <p className="font-bold text-gray-900">₺{group.subtotal.toFixed(2)}</p>
                  </div>
                </div>

                {/* Items */}
                <div className="divide-y divide-gray-100">
                  {group.items.map((item) => (
                    <div key={item.menuItemId} className="p-4 flex gap-4">
                      {/* Item Image */}
                      <div className="w-20 h-20 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0 relative">
                        {item.imageUrl ? (
                          <Image 
                            src={item.imageUrl} 
                            alt={item.name}
                            fill
                            sizes="80px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Leaf className="w-8 h-8 text-gray-300" />
                          </div>
                        )}
                      </div>

                      {/* Item Details */}
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900">{item.name}</h4>
                        <p className="text-green-600 font-bold mt-1">₺{item.price.toFixed(2)}</p>
                        {item.specialInstructions && (
                          <p className="text-xs text-gray-500 mt-1">Note: {item.specialInstructions}</p>
                        )}
                      </div>

                      {/* Quantity Controls */}
                      <div className="flex flex-col items-end gap-2">
                        <button
                          onClick={() => removeItem(item.menuItemId)}
                          className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-2 bg-gray-100 rounded-lg">
                          <button
                            onClick={() => updateQuantity(item.menuItemId, item.quantity - 1)}
                            className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-8 text-center font-medium">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.menuItemId, item.quantity + 1)}
                            className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Order Summary</h3>

              {/* Delivery Address */}
              <div className="mb-6 relative">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-500">Deliver to</span>
                  <button 
                    onClick={() => setShowAddressModal(true)}
                    className="text-sm text-green-600 font-medium hover:text-green-700"
                  >
                    Change
                  </button>
                </div>
                <div className="flex items-start gap-2 p-3 bg-gray-50 rounded-xl">
                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div>
                    <p className="font-medium text-gray-900 text-sm">{selectedAddress.label}</p>
                    <p className="text-xs text-gray-500">{selectedAddress.address}</p>
                  </div>
                </div>

                {/* Address Selection Modal */}
                <AnimatePresence>
                  {showAddressModal && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute z-10 mt-2 w-full bg-white rounded-xl shadow-lg border border-gray-200 p-3"
                    >
                      <p className="text-sm font-medium text-gray-900 mb-2">Select Delivery Address</p>
                      <div className="space-y-2">
                        {savedAddresses.map((addr) => (
                          <button
                            key={addr.id}
                            onClick={() => {
                              setSelectedAddress(addr);
                              setShowAddressModal(false);
                            }}
                            className={`w-full text-left p-3 rounded-lg transition-colors ${
                              selectedAddress.id === addr.id 
                                ? 'bg-green-50 border-2 border-green-400' 
                                : 'hover:bg-gray-50 border border-gray-200'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <p className="font-medium text-gray-900 text-sm">{addr.label}</p>
                              {addr.isDefault && (
                                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Default</span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 mt-1">{addr.address}</p>
                          </button>
                        ))}
                      </div>
                      <Link
                        href="/profile?tab=addresses"
                        className="block text-center text-sm text-green-600 font-medium mt-3 hover:text-green-700"
                      >
                        + Add New Address
                      </Link>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Payment Method Selection */}
              <div className="mb-6">
                <h4 className="text-sm font-medium text-gray-700 mb-3">Payment Method</h4>
                <div className="space-y-2">
                  {/* Credit Card Option */}
                  <label className="flex items-start gap-3 p-3 border border-gray-200 rounded-xl cursor-pointer hover:border-green-400 transition-colors has-[:checked]:border-green-500 has-[:checked]:bg-green-50">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="card"
                      defaultChecked
                      className="mt-1 text-green-500 focus:ring-green-500"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-gray-600" />
                        <span className="font-medium text-gray-900">Credit / Debit Card</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Secure payment via Stripe</p>
                      
                      {/* Stripe Elements Placeholder */}
                      <div className="mt-3 p-4 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                        <div className="space-y-3">
                          <div>
                            <label className="text-xs text-gray-500">Card Number</label>
                            <div className="h-10 bg-white rounded border border-gray-200 px-3 flex items-center text-gray-400 text-sm">
                              •••• •••• •••• ••••
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-gray-500">Expiry</label>
                              <div className="h-10 bg-white rounded border border-gray-200 px-3 flex items-center text-gray-400 text-sm">
                                MM/YY
                              </div>
                            </div>
                            <div>
                              <label className="text-xs text-gray-500">CVC</label>
                              <div className="h-10 bg-white rounded border border-gray-200 px-3 flex items-center text-gray-400 text-sm">
                                •••
                              </div>
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-gray-400 text-center mt-3">
                          🔒 Powered by Stripe (Demo Mode)
                        </p>
                      </div>
                    </div>
                  </label>

                  {/* Cash on Delivery Option */}
                  <label className="flex items-start gap-3 p-3 border border-gray-200 rounded-xl cursor-pointer hover:border-green-400 transition-colors has-[:checked]:border-green-500 has-[:checked]:bg-green-50">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cash"
                      className="mt-1 text-green-500 focus:ring-green-500"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-gray-600" />
                        <span className="font-medium text-gray-900">Cash on Delivery</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Pay when your order arrives</p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="space-y-3 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Subtotal</span>
                  <span className="text-gray-900">₺{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">
                    Delivery Fee {groupedItems.length > 1 && `(×${groupedItems.length})`}
                  </span>
                  <span className="text-gray-900">₺{deliveryFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Service Fee (5%)</span>
                  <span className="text-gray-900">₺{serviceFee.toFixed(2)}</span>
                </div>
                <div className="border-t border-gray-100 pt-3 flex justify-between">
                  <span className="font-bold text-gray-900">Total</span>
                  <span className="font-bold text-xl text-green-600">₺{total.toFixed(2)}</span>
                </div>
              </div>

              {/* Estimated Time */}
              <div className="flex items-center gap-2 text-sm text-gray-500 mb-6 p-3 bg-gray-50 rounded-xl">
                <Clock className="w-4 h-4" />
                <span>Estimated delivery: 25-40 min</span>
              </div>

              {/* Error Message */}
              {checkoutError && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                  {checkoutError}
                </div>
              )}

              {/* Checkout Button */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleCheckout}
                disabled={isCheckingOut}
                className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-green-500 text-white rounded-xl font-bold text-lg hover:bg-green-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isCheckingOut ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5" />
                    Checkout • ₺{total.toFixed(2)}
                  </>
                )}
              </motion.button>

              <p className="text-xs text-gray-400 text-center mt-4">
                By placing an order, you agree to our Terms of Service
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
