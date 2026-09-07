// Live Orders Kanban Board Component
'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { 
  Clock, 
  ChefHat, 
  Package, 
  CheckCircle, 
  User, 
  Phone,
  Leaf,
  MoreVertical,
  AlertCircle
} from 'lucide-react';

type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed';

interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  items: { name: string; quantity: number; isRescue: boolean }[];
  total: number;
  status: OrderStatus;
  createdAt: Date;
  estimatedReadyTime?: Date;
  isRescueOrder: boolean;
}

interface OrdersKanbanProps {
  orders: Order[];
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onOrderClick?: (order: Order) => void;
}

// Mock orders generator
export function generateMockOrders(): Order[] {
  const now = new Date();
  return [
    {
      id: '1',
      orderNumber: '#R2401',
      customerName: 'John D.',
      customerPhone: '+1 555-1234',
      items: [
        { name: 'Grilled Salmon', quantity: 1, isRescue: true },
        { name: 'Caesar Salad', quantity: 1, isRescue: false },
      ],
      total: 19.49,
      status: 'pending',
      createdAt: new Date(now.getTime() - 5 * 60000),
      isRescueOrder: true,
    },
    {
      id: '2',
      orderNumber: '#R2402',
      customerName: 'Sarah M.',
      items: [
        { name: 'Truffle Risotto', quantity: 2, isRescue: true },
      ],
      total: 18.50,
      status: 'preparing',
      createdAt: new Date(now.getTime() - 12 * 60000),
      estimatedReadyTime: new Date(now.getTime() + 8 * 60000),
      isRescueOrder: true,
    },
    {
      id: '3',
      orderNumber: '#2403',
      customerName: 'Mike R.',
      items: [
        { name: 'Beef Tenderloin', quantity: 1, isRescue: false },
        { name: 'Lobster Bisque', quantity: 1, isRescue: false },
      ],
      total: 48.00,
      status: 'preparing',
      createdAt: new Date(now.getTime() - 18 * 60000),
      estimatedReadyTime: new Date(now.getTime() + 5 * 60000),
      isRescueOrder: false,
    },
    {
      id: '4',
      orderNumber: '#R2404',
      customerName: 'Emma L.',
      items: [
        { name: 'Chocolate Lava Cake', quantity: 3, isRescue: true },
      ],
      total: 18.00,
      status: 'ready',
      createdAt: new Date(now.getTime() - 25 * 60000),
      isRescueOrder: true,
    },
    {
      id: '5',
      orderNumber: '#2405',
      customerName: 'Alex K.',
      items: [
        { name: 'Caesar Salad', quantity: 2, isRescue: false },
      ],
      total: 28.00,
      status: 'completed',
      createdAt: new Date(now.getTime() - 45 * 60000),
      isRescueOrder: false,
    },
  ];
}

const COLUMNS: { id: OrderStatus; title: string; icon: React.ReactNode; color: string }[] = [
  { id: 'pending', title: 'New Orders', icon: <AlertCircle className="w-5 h-5" />, color: 'orange' },
  { id: 'preparing', title: 'Preparing', icon: <ChefHat className="w-5 h-5" />, color: 'blue' },
  { id: 'ready', title: 'Ready for Pickup', icon: <Package className="w-5 h-5" />, color: 'green' },
  { id: 'completed', title: 'Completed', icon: <CheckCircle className="w-5 h-5" />, color: 'gray' },
];

function OrderCard({ 
  order, 
  onStatusChange,
  onClick 
}: { 
  order: Order; 
  onStatusChange: (newStatus: OrderStatus) => void;
  onClick?: () => void;
}) {
  const [showActions, setShowActions] = useState(false);
  
  const timeSinceOrder = Math.floor((Date.now() - order.createdAt.getTime()) / 60000);
  
  const nextStatus: Record<OrderStatus, OrderStatus | null> = {
    pending: 'preparing',
    preparing: 'ready',
    ready: 'completed',
    completed: null,
  };
  
  const nextAction: Record<OrderStatus, string> = {
    pending: 'Start Preparing',
    preparing: 'Mark Ready',
    ready: 'Complete',
    completed: '',
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ y: -2 }}
      onClick={onClick}
      className={`
        bg-white rounded-xl shadow-sm border-2 p-4 cursor-pointer
        ${order.isRescueOrder ? 'border-green-200' : 'border-gray-100'}
      `}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="font-bold text-gray-900">{order.orderNumber}</span>
          {order.isRescueOrder && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="bg-green-100 text-green-700 text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1"
            >
              <Leaf className="w-3 h-3" />
              Rescue
            </motion.span>
          )}
        </div>
        
        <div className="relative">
          <button
            onClick={(e) => { e.stopPropagation(); setShowActions(!showActions); }}
            className="p-1 hover:bg-gray-100 rounded-lg"
          >
            <MoreVertical className="w-4 h-4 text-gray-400" />
          </button>
          
          <AnimatePresence>
            {showActions && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="absolute right-0 top-8 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-10"
              >
                <button className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50">
                  View Details
                </button>
                <button className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 text-red-600">
                  Cancel Order
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Customer Info */}
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
          <User className="w-4 h-4 text-gray-500" />
        </div>
        <div>
          <p className="text-sm font-medium text-gray-900">{order.customerName}</p>
          {order.customerPhone && (
            <p className="text-xs text-gray-500 flex items-center gap-1">
              <Phone className="w-3 h-3" />
              {order.customerPhone}
            </p>
          )}
        </div>
      </div>

      {/* Items */}
      <div className="space-y-1 mb-3">
        {order.items.map((item, i) => (
          <div key={i} className="flex items-center justify-between text-sm">
            <span className={`${item.isRescue ? 'text-green-700' : 'text-gray-600'}`}>
              {item.quantity}× {item.name}
            </span>
            {item.isRescue && <Leaf className="w-3 h-3 text-green-500" />}
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-3 border-t border-gray-100">
        <div className="flex items-center gap-1 text-xs text-gray-500">
          <Clock className="w-3 h-3" />
          {timeSinceOrder}m ago
        </div>
        <span className="font-bold text-gray-900">${order.total.toFixed(2)}</span>
      </div>

      {/* Action Button */}
      {nextStatus[order.status] && (
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={(e) => {
            e.stopPropagation();
            onStatusChange(nextStatus[order.status]!);
          }}
          className={`
            w-full mt-3 py-2 rounded-lg font-medium text-sm transition-colors
            ${order.status === 'pending' 
              ? 'bg-orange-500 text-white hover:bg-orange-600' 
              : order.status === 'preparing'
                ? 'bg-blue-500 text-white hover:bg-blue-600'
                : 'bg-green-500 text-white hover:bg-green-600'
            }
          `}
        >
          {nextAction[order.status]}
        </motion.button>
      )}
    </motion.div>
  );
}

export function OrdersKanban({ orders, onStatusChange, onOrderClick }: OrdersKanbanProps) {
  const getOrdersByStatus = useCallback((status: OrderStatus) => {
    return orders.filter(o => o.status === status);
  }, [orders]);

  return (
    <div className="bg-white rounded-2xl shadow-lg p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Live Orders</h2>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm font-medium">
            <Leaf className="w-4 h-4" />
            {orders.filter(o => o.isRescueOrder).length} Rescue Orders
          </div>
          <span className="text-sm text-gray-500">
            {orders.length} total orders
          </span>
        </div>
      </div>

      {/* Kanban Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {COLUMNS.map(column => {
          const columnOrders = getOrdersByStatus(column.id);
          
          const colorClasses: Record<string, string> = {
            orange: 'bg-orange-50 border-orange-200',
            blue: 'bg-blue-50 border-blue-200',
            green: 'bg-green-50 border-green-200',
            gray: 'bg-gray-50 border-gray-200',
          };
          
          const headerColors: Record<string, string> = {
            orange: 'text-orange-600',
            blue: 'text-blue-600',
            green: 'text-green-600',
            gray: 'text-gray-600',
          };

          return (
            <div
              key={column.id}
              className={`rounded-xl border-2 ${colorClasses[column.color]} p-4`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-4">
                <div className={`flex items-center gap-2 ${headerColors[column.color]}`}>
                  {column.icon}
                  <span className="font-semibold">{column.title}</span>
                </div>
                <span className={`
                  w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold
                  ${column.color === 'orange' ? 'bg-orange-200 text-orange-700' :
                    column.color === 'blue' ? 'bg-blue-200 text-blue-700' :
                    column.color === 'green' ? 'bg-green-200 text-green-700' :
                    'bg-gray-200 text-gray-700'
                  }
                `}>
                  {columnOrders.length}
                </span>
              </div>

              {/* Orders */}
              <div className="space-y-3 min-h-[200px]">
                <AnimatePresence>
                  {columnOrders.map(order => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      onStatusChange={(newStatus) => onStatusChange(order.id, newStatus)}
                      onClick={() => onOrderClick?.(order)}
                    />
                  ))}
                </AnimatePresence>
                
                {columnOrders.length === 0 && (
                  <div className="h-32 flex items-center justify-center text-gray-400 text-sm">
                    No orders
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
