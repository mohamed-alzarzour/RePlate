// Order Status Timeline Component - Floating UI overlay
'use client';

import { motion } from 'framer-motion';
import { Check, ChefHat, Bike, MapPin, Clock, Phone, MessageCircle } from 'lucide-react';

export type OrderTrackingStatus = 
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'on_the_way'
  | 'arriving'
  | 'delivered'
  | 'cancelled';

interface StatusStep {
  id: OrderTrackingStatus;
  label: string;
  icon: React.ReactNode;
  description: string;
}

const STATUS_STEPS: StatusStep[] = [
  { id: 'pending', label: 'Order Placed', icon: <Clock className="w-5 h-5" />, description: 'Waiting for restaurant confirmation' },
  { id: 'confirmed', label: 'Order Confirmed', icon: <Check className="w-5 h-5" />, description: 'Restaurant received your order' },
  { id: 'preparing', label: 'Preparing', icon: <ChefHat className="w-5 h-5" />, description: 'Your food is being prepared' },
  { id: 'picked_up', label: 'Picked Up', icon: <Bike className="w-5 h-5" />, description: 'Courier has your order' },
  { id: 'on_the_way', label: 'On the Way', icon: <MapPin className="w-5 h-5" />, description: 'Heading to your location' },
  { id: 'delivered', label: 'Arrived', icon: <Check className="w-5 h-5" />, description: 'Enjoy your meal!' },
];

interface OrderStatusTimelineProps {
  currentStatus: OrderTrackingStatus;
  estimatedTime?: string;
  courierName?: string;
  courierPhone?: string;
  onCallCourier?: () => void;
  onMessageCourier?: () => void;
}

export function OrderStatusTimeline({
  currentStatus,
  estimatedTime,
  courierName,
  courierPhone,
  onCallCourier,
  onMessageCourier,
}: OrderStatusTimelineProps) {
  const currentStepIndex = STATUS_STEPS.findIndex(s => s.id === currentStatus);

  const getStepStatus = (index: number): 'completed' | 'current' | 'upcoming' => {
    if (index < currentStepIndex) return 'completed';
    if (index === currentStepIndex) return 'current';
    return 'upcoming';
  };

  return (
    <motion.div
      initial={{ y: 50, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="bg-white rounded-t-3xl shadow-2xl overflow-hidden"
    >
      {/* Header with ETA */}
      <div className="bg-gradient-to-r from-green-500 to-emerald-600 p-6 text-white">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-bold">Order on the way!</h2>
          <motion.div
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full"
          >
            <Clock className="w-4 h-4" />
            <span className="font-medium">{estimatedTime || '15 min'}</span>
          </motion.div>
        </div>
        <p className="text-green-100 text-sm">
          {STATUS_STEPS[currentStepIndex]?.description || 'Tracking your order'}
        </p>
      </div>

      {/* Courier Info (when picked up) */}
      {currentStepIndex >= 2 && courierName && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          className="border-b border-gray-100"
        >
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                <span className="text-2xl">🛵</span>
              </div>
              <div>
                <p className="font-semibold text-gray-900">{courierName}</p>
                <p className="text-sm text-gray-500">Your courier</p>
              </div>
            </div>
            <div className="flex gap-2">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={onMessageCourier}
                className="p-3 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors"
              >
                <MessageCircle className="w-5 h-5 text-gray-600" />
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={onCallCourier}
                className="p-3 bg-green-500 rounded-full hover:bg-green-600 transition-colors"
              >
                <Phone className="w-5 h-5 text-white" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Status Timeline */}
      <div className="p-6">
        <div className="relative">
          {STATUS_STEPS.map((step, index) => {
            const status = getStepStatus(index);
            const isLast = index === STATUS_STEPS.length - 1;

            return (
              <div key={step.id} className="flex items-start mb-6 last:mb-0">
                {/* Step indicator */}
                <div className="relative flex flex-col items-center">
                  <motion.div
                    initial={false}
                    animate={{
                      scale: status === 'current' ? [1, 1.2, 1] : 1,
                      backgroundColor: 
                        status === 'completed' ? '#22C55E' :
                        status === 'current' ? '#22C55E' : '#E5E7EB',
                    }}
                    transition={{
                      scale: { duration: 1.5, repeat: status === 'current' ? Infinity : 0 },
                    }}
                    className={`
                      w-10 h-10 rounded-full flex items-center justify-center z-10
                      ${status === 'completed' || status === 'current' ? 'text-white' : 'text-gray-400'}
                    `}
                  >
                    {status === 'completed' ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      step.icon
                    )}
                  </motion.div>
                  
                  {/* Connector line */}
                  {!isLast && (
                    <div className="absolute top-10 left-1/2 transform -translate-x-1/2 w-0.5 h-12">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: status === 'completed' ? '100%' : '0%' }}
                        transition={{ duration: 0.5, delay: index * 0.2 }}
                        className="w-full bg-green-500"
                      />
                      <div className="absolute inset-0 bg-gray-200" style={{ zIndex: -1 }} />
                    </div>
                  )}
                </div>

                {/* Step content */}
                <div className="ml-4 flex-1">
                  <h3 className={`font-semibold ${
                    status === 'upcoming' ? 'text-gray-400' : 'text-gray-900'
                  }`}>
                    {step.label}
                  </h3>
                  <p className={`text-sm ${
                    status === 'upcoming' ? 'text-gray-300' : 'text-gray-500'
                  }`}>
                    {step.description}
                  </p>
                </div>

                {/* Status badge */}
                {status === 'current' && (
                  <motion.span
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="px-2 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full"
                  >
                    In Progress
                  </motion.span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
