// Restaurant Partner Dashboard Page
'use client';

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { 
  Store, 
  Bell, 
  Settings, 
  LogOut, 
  Menu,
  Moon,
  TrendingUp,
  Users
} from 'lucide-react';
import { 
  WasteAnalyticsChart, 
  generateMockWasteData 
} from '@/presentation/components/features/dashboard/WasteAnalyticsChart';
import { 
  RescueModeToggle, 
  generateMockMenuItems 
} from '@/presentation/components/features/dashboard/RescueModeToggle';
import { 
  OrdersKanban, 
  generateMockOrders 
} from '@/presentation/components/features/dashboard/OrdersKanban';

type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed';

export default function DashboardPage() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('7d');
  
  // Mock data
  const [wasteData] = useState(() => generateMockWasteData(period === '7d' ? 7 : period === '30d' ? 30 : 90));
  const [menuItems, setMenuItems] = useState(() => generateMockMenuItems());
  const [orders, setOrders] = useState(() => generateMockOrders());

  // Handlers
  const handleToggleItem = useCallback((itemId: string, enabled: boolean) => {
    setMenuItems(prev => prev.map(item => 
      item.id === itemId ? { ...item, isRescueEnabled: enabled } : item
    ));
  }, []);

  const handleToggleAll = useCallback((enabled: boolean) => {
    setMenuItems(prev => prev.map(item => ({ ...item, isRescueEnabled: enabled })));
  }, []);

  const handleQuantityChange = useCallback((itemId: string, quantity: number) => {
    setMenuItems(prev => prev.map(item => 
      item.id === itemId ? { ...item, quantity } : item
    ));
  }, []);

  const handlePriceChange = useCallback((itemId: string, price: number) => {
    setMenuItems(prev => prev.map(item => 
      item.id === itemId ? { ...item, rescuePrice: price } : item
    ));
  }, []);

  const handleOrderStatusChange = useCallback((orderId: string, newStatus: OrderStatus) => {
    setOrders(prev => prev.map(order => 
      order.id === orderId ? { ...order, status: newStatus } : order
    ));
  }, []);

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 256 : 80 }}
        className="bg-gray-900 text-white flex flex-col fixed h-full z-30"
      >
        {/* Logo */}
        <div className="p-4 flex items-center gap-3 border-b border-gray-800">
          <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center flex-shrink-0">
            <Store className="w-6 h-6" />
          </div>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="overflow-hidden"
            >
              <h1 className="font-bold text-lg">RePlate</h1>
              <p className="text-xs text-gray-400">Partner Portal</p>
            </motion.div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4">
          {[
            { icon: <TrendingUp className="w-5 h-5" />, label: 'Analytics', active: true },
            { icon: <Moon className="w-5 h-5" />, label: 'Rescue Mode', active: false },
            { icon: <Menu className="w-5 h-5" />, label: 'Menu', active: false },
            { icon: <Users className="w-5 h-5" />, label: 'Orders', active: false },
            { icon: <Settings className="w-5 h-5" />, label: 'Settings', active: false },
          ].map((item, i) => (
            <button
              key={i}
              className={`
                w-full flex items-center gap-3 px-4 py-3 transition-colors
                ${item.active 
                  ? 'bg-green-500/20 text-green-400 border-r-2 border-green-500' 
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                }
              `}
            >
              {item.icon}
              {sidebarOpen && <span className="font-medium">{item.label}</span>}
            </button>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-gray-800">
          <button className="w-full flex items-center gap-3 px-4 py-2 text-gray-400 hover:text-white transition-colors">
            <LogOut className="w-5 h-5" />
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main 
        className="flex-1 transition-all duration-300"
        style={{ marginLeft: sidebarOpen ? 256 : 80 }}
      >
        {/* Top Bar */}
        <header className="bg-white shadow-sm sticky top-0 z-20">
          <div className="flex items-center justify-between px-6 py-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <Menu className="w-5 h-5 text-gray-600" />
              </button>
              <div>
                <h2 className="text-xl font-bold text-gray-900">Good Evening! 🌙</h2>
                <p className="text-sm text-gray-500">Green Garden Bistro</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              {/* Rescue Mode Status */}
              <div className="flex items-center gap-2 bg-green-100 text-green-700 px-4 py-2 rounded-full">
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-2 h-2 bg-green-500 rounded-full"
                />
                <span className="text-sm font-medium">Rescue Mode Active</span>
              </div>
              
              <button className="relative p-2 hover:bg-gray-100 rounded-full">
                <Bell className="w-5 h-5 text-gray-600" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
              </button>
              
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-white font-bold">
                GB
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="p-6 space-y-6">
          {/* Quick Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl p-6 text-white"
            >
              <p className="text-green-100 text-sm mb-1">Tonight&apos;s Rescue Items</p>
              <p className="text-4xl font-bold">
                {menuItems.filter(m => m.isRescueEnabled).length}
              </p>
              <p className="text-sm text-green-200 mt-2">of {menuItems.length} items enabled</p>
            </motion.div>
            
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl p-6 text-white"
            >
              <p className="text-blue-100 text-sm mb-1">Active Orders</p>
              <p className="text-4xl font-bold">
                {orders.filter(o => o.status !== 'completed').length}
              </p>
              <p className="text-sm text-blue-200 mt-2">
                {orders.filter(o => o.isRescueOrder && o.status !== 'completed').length} rescue orders
              </p>
            </motion.div>
            
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl p-6 text-white"
            >
              <p className="text-purple-100 text-sm mb-1">This Week&apos;s Savings</p>
              <p className="text-4xl font-bold">
                ${wasteData.reduce((acc, d) => acc + d.moneySaved, 0).toLocaleString()}
              </p>
              <p className="text-sm text-purple-200 mt-2">
                +18% vs last week
              </p>
            </motion.div>
          </div>

          {/* Analytics Chart */}
          <WasteAnalyticsChart
            data={wasteData}
            period={period}
            onPeriodChange={setPeriod}
          />

          {/* Two Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Rescue Mode Toggle */}
            <RescueModeToggle
              items={menuItems}
              onToggleItem={handleToggleItem}
              onToggleAll={handleToggleAll}
              onQuantityChange={handleQuantityChange}
              onPriceChange={handlePriceChange}
            />

            {/* Orders Kanban - Compact View */}
            <div className="lg:col-span-1">
              <OrdersKanban
                orders={orders}
                onStatusChange={handleOrderStatusChange}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
