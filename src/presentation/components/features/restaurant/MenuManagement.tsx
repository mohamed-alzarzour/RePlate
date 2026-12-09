// Menu Management Component - CRUD for menu items
'use client';

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, 
  Pencil, 
  Trash2, 
  X, 
  Search,
  Image as ImageIcon,
  DollarSign,
  Tag,
  FileText,
  Loader2,
  Check,
  AlertTriangle,
  Upload,
  ClipboardList,
  Sparkles
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { UploadDropzone } from '@/lib/uploadthing';
import { RescueSettingsModal } from './RescueSettingsModal';
import { DualImageInput } from '../../common/DualImageInput';

// Types
interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
  ingredients?: string;
  nutritionInfo?: string;
  maxDailyQuantity?: number;
  soldCount?: number;
  nightlyRescueItems?: any[]; // Simplified for display
  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

// Mock data
const MOCK_MENU_ITEMS: MenuItem[] = [
  { id: '1', name: 'Grilled Salmon', description: 'Fresh Atlantic salmon with herbs', price: 24.99, category: 'Main Course', imageUrl: '/images/food/salmon.jpg', isAvailable: true, maxDailyQuantity: 20 },
  { id: '2', name: 'Caesar Salad', description: 'Romaine lettuce with Caesar dressing', price: 12.99, category: 'Salads', imageUrl: '/images/food/caesar.jpg', isAvailable: true },
  { id: '3', name: 'Margherita Pizza', description: 'Classic tomato, mozzarella, basil', price: 16.99, category: 'Pizza', imageUrl: '/images/food/pizza.jpg', isAvailable: true, maxDailyQuantity: 50 },
  { id: '4', name: 'Chocolate Cake', description: 'Rich chocolate with ganache', price: 8.99, category: 'Desserts', imageUrl: '/images/food/cake.jpg', isAvailable: false },
  { id: '5', name: 'Beef Burger', description: 'Angus beef with all the fixings', price: 14.99, category: 'Main Course', imageUrl: '/images/food/burger.jpg', isAvailable: true },
];

const CATEGORIES = ['Burgers', 'Pizza', 'Sushi', 'Desserts', 'Drinks', 'Healthy', 'Traditional', 'Main Course', 'Starter', 'Sides', 'Salads'];

// Form schema
const menuItemSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  price: z.number().min(0.01, 'Price must be greater than 0'),
  category: z.string().min(1, 'Please select a category'),
  imageUrl: z.string().url('Please enter a valid URL').or(z.string().length(0)),
  ingredients: z.string().optional(),
  nutritionInfo: z.string().optional(),
  maxDailyQuantity: z.number().optional(),
});

type MenuItemFormData = z.infer<typeof menuItemSchema>;

interface MenuManagementProps {
  restaurantId?: string;
  initialItems?: MenuItem[];
  availableCategories?: string[];
  onUpdate?: () => void;
}

export function MenuManagement({ restaurantId, initialItems = [], availableCategories = [], onUpdate }: MenuManagementProps) {
  const [items, setItems] = useState<MenuItem[]>(initialItems);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>('');

  // Sync items when props change
  useEffect(() => {
    if (initialItems) {
      setItems(initialItems);
    }
  }, [initialItems]);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<MenuItemFormData>();

  const [isRescueModalOpen, setIsRescueModalOpen] = useState(false);



  // Filter items
  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = !selectedCategory || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // Open modal for create/edit
  const openModal = useCallback((item?: MenuItem) => {
    if (item) {
      setEditingItem(item);
      setValue('name', item.name);
      setValue('description', item.description);
      setValue('price', item.price);
      setValue('category', item.category);
      setValue('imageUrl', item.imageUrl || '');
      setValue('ingredients', item.ingredients || '');
      setValue('nutritionInfo', item.nutritionInfo || '');
      setValue('maxDailyQuantity', item.maxDailyQuantity);
    } else {
      setEditingItem(null);
      reset();
    }
    setIsModalOpen(true);
  }, [reset, setValue]);

  // Close modal
  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingItem(null);
    reset();
  }, [reset]);

  // Submit handler
  const onSubmit = useCallback(async (data: MenuItemFormData) => {
    if (!restaurantId) return;
    
    setIsSubmitting(true);
    
    try {
      // Sanitize data
      const payload = {
        ...data,
        price: Number(data.price),
        maxDailyQuantity: data.maxDailyQuantity ? Number(data.maxDailyQuantity) : null,
        imageUrl: data.imageUrl || (editingItem ? editingItem.imageUrl : null),
      };

      let response;
      if (editingItem) {
        // Update existing item
        response = await fetch(`/api/restaurant/menu/${editingItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        // Create new item
        response = await fetch('/api/restaurant/menu', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            restaurantId,
          }),
        });
      }

      if (!response.ok) {
        const text = await response.text();
        console.error('Server error status:', response.status, response.statusText);
        console.error('Server error raw body:', text);
        
        let errorData = {};
        try {
            errorData = JSON.parse(text);
        } catch (e) {
            // Not JSON
        }
        console.error('Server error parsed:', errorData);
        throw new Error((errorData as any).details || (errorData as any).error || `Request failed: ${response.status} ${response.statusText}`);
      }
      
      if (onUpdate) {
        onUpdate(); // Refresh parent data
      }
      closeModal();
      
    } catch (error) {
      console.error('Menu save error:', error);
      alert(error instanceof Error ? error.message : 'Failed to save menu item');
    } finally {
      setIsSubmitting(false);
    }
  }, [editingItem, closeModal, restaurantId, onUpdate]);

  // Delete handler
  const handleDelete = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/api/restaurant/menu/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) throw new Error('Failed to delete item');

      if (onUpdate) onUpdate();
      setDeleteConfirm(null);
    } catch (error) {
      console.error('Delete error:', error);
      alert('Failed to delete item');
    }
  }, [onUpdate]);

  // Toggle availability
  const toggleAvailability = useCallback(async (id: string, currentStatus: boolean) => {
    try {
      const response = await fetch(`/api/restaurant/menu/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAvailable: !currentStatus }),
      });

      if (!response.ok) throw new Error('Failed to update status');

      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Status update error:', error);
    }
  }, [onUpdate]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Menu Management</h2>
          <p className="text-gray-500">{items.length} items in your menu</p>
        </div>
        <div className="flex gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setIsRescueModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-xl font-medium hover:from-orange-600 hover:to-red-700 transition-colors shadow-sm"
          >
            <Sparkles className="w-5 h-5" />
            <span className="hidden sm:inline">Rescue Settings</span>
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => openModal()}
            className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
          >
            <Plus className="w-5 h-5" />
            <span className="hidden sm:inline">Add Menu Item</span>
          </motion.button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search menu items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>
        
        {/* Category Filter */}
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
        >
          <option value="">All Categories</option>
          {availableCategories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      {/* Menu Items Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Image</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Category</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Price</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <AnimatePresence>
                {filteredItems.map((item) => (
                  <motion.tr
                    key={item.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div 
                        className="w-12 h-12 rounded-lg bg-cover bg-center bg-gray-100"
                        style={{ backgroundImage: `url(${item.imageUrl})` }}
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <div className="flex items-center gap-2">
                           <p className="font-medium text-gray-900">{item.name}</p>
                           {item.approvalStatus === 'PENDING' && (
                               <span className="px-1.5 py-0.5 bg-yellow-100 text-yellow-800 text-[10px] font-bold uppercase rounded-md border border-yellow-200">
                                   Pending Approval
                               </span>
                           )}
                           {item.approvalStatus === 'REJECTED' && (
                               <span className="px-1.5 py-0.5 bg-red-100 text-red-800 text-[10px] font-bold uppercase rounded-md border border-red-200">
                                   Rejected
                               </span>
                           )}
                        </div>
                        <p className="text-sm text-gray-500 truncate max-w-xs">{item.description}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 bg-gray-100 text-gray-700 text-sm rounded-lg">
                        {item.category}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        {/* Pricing Display */}
                        {item.nightlyRescueItems && item.nightlyRescueItems.length > 0 ? (
                            <div className="flex flex-col">
                                <span className="text-gray-400 line-through text-xs">₺{item.price.toFixed(2)}</span>
                                <span className="font-bold text-green-600 text-lg">
                                    ₺{item.nightlyRescueItems[0].rescuePrice?.toFixed(2) || '0.00'}
                                </span>
                                <span className="px-2 py-0.5 bg-green-100 text-green-700 text-[10px] uppercase font-bold rounded-full w-fit mt-1">
                                    Rescue Qty: {item.nightlyRescueItems[0].quantityAvailable}
                                </span>
                            </div>
                        ) : (
                            <span className="font-semibold text-gray-900">₺{item.price.toFixed(2)}</span>
                        )}

                        {/* Sold Counts */}
                        {item.maxDailyQuantity && (
                          <span className="text-xs text-gray-500 mt-1">
                            Sold: {item.soldCount || 0} / {item.maxDailyQuantity}
                          </span>
                        )}
                        {!item.maxDailyQuantity && (
                           <span className="text-xs text-gray-500 mt-1">
                            Sold: {item.soldCount || 0}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {item.maxDailyQuantity && (item.soldCount || 0) >= item.maxDailyQuantity ? (
                        <span className="px-3 py-1 bg-red-100 text-red-700 text-sm font-medium rounded-full">
                          Sold Out
                        </span>
                      ) : (
                        <button
                          onClick={() => toggleAvailability(item.id, item.isAvailable)}
                          className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                            item.isAvailable 
                              ? 'bg-green-100 text-green-700 hover:bg-green-200' 
                              : 'bg-red-100 text-red-700 hover:bg-red-200'
                          }`}
                        >
                          {item.isAvailable ? 'Available' : 'Unavailable'}
                        </button>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={() => openModal(item)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </motion.button>
                        
                        {deleteConfirm === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleDelete(item.id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteConfirm(null)}
                              className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <motion.button
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => setDeleteConfirm(item.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </motion.button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          
          {filteredItems.length === 0 && (
            <div className="p-12 text-center">
              <p className="text-gray-500">No menu items found</p>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={closeModal}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-100">
                <h3 className="text-xl font-bold text-gray-900">
                  {editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
                </h3>
                <button
                  onClick={closeModal}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                {/* Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Item Name
                  </label>
                  <div className="relative">
                    <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      {...register('name', { required: true })}
                      type="text"
                      placeholder="Grilled Salmon"
                      className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    {...register('description', { required: true })}
                    rows={3}
                    placeholder="Describe your dish..."
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                  />
                  {errors.description && <p className="text-red-500 text-xs mt-1">{errors.description.message}</p>}
                </div>

                {/* Price & Category Row */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Price */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Price
                    </label>
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        {...register('price', { required: true, valueAsNumber: true })}
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="24.99"
                        className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      />
                    </div>
                    {errors.price && <p className="text-red-500 text-xs mt-1">{errors.price.message}</p>}
                  </div>

                  {/* Category */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Category
                    </label>
                    <div className="relative">
                      <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <select
                        {...register('category', { required: true })}
                        className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent appearance-none"
                      >
                        <option value="">Select category</option>
                        {availableCategories.length > 0 ? (
                          availableCategories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))
                        ) : (
                          <option value="" disabled>No categories enabled in Settings</option>
                        )}
                      </select>
                      {availableCategories.length === 0 && (
                        <p className="text-xs text-orange-500 mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Please enable categories in Settings tab first.
                        </p>
                      )}
                    </div>
                    {errors.category && <p className="text-red-500 text-xs mt-1">{errors.category.message}</p>}
                  </div>
                </div>

                {/* Stock Limit */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Max Daily Quantity (Optional)
                  </label>
                  <div className="relative">
                    <ClipboardList className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      {...register('maxDailyQuantity', { valueAsNumber: true })}
                      type="number"
                      min="1"
                      placeholder="e.g. 50 (Leave blank for unlimited)"
                      className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">Set a fixed limit for how many can be sold per day</p>
                </div>

                {/* Image Input */}
                <div>
                  <DualImageInput
                    label="Menu Item Image"
                    value={watch('imageUrl') || null}
                    onChange={(url) => {
                      setValue('imageUrl', url || '', { shouldDirty: true });
                      // If we keep uploadedImageUrl for local state, we can sync it, but form state is enough
                    }}
                    endpoint="menuItemImage"
                  />
                  {/* Hidden input not needed if using setValue, handled by react-hook-form via watch/setValue */}
                </div>

                {/* Ingredients */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ingredients
                  </label>
                  <textarea
                    {...register('ingredients')}
                    rows={2}
                    placeholder="List main ingredients (e.g., Salmon, olive oil, garlic, lemon, fresh herbs)"
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                  />
                  <p className="text-xs text-gray-500 mt-1">Comma-separated list of ingredients</p>
                </div>

                {/* Nutritional Info */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Nutritional Information
                  </label>
                  <textarea
                    {...register('nutritionInfo')}
                    rows={2}
                    placeholder="e.g., Calories: 350, Protein: 28g, Carbs: 12g, Fat: 18g"
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                  />
                  <p className="text-xs text-gray-500 mt-1">Optional nutritional details for health-conscious customers</p>
                </div>
                </div>



                {/* Submit Button - Sticky Footer */}
                <div className="sticky bottom-0 bg-white border-t border-gray-100 p-4 flex gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 px-4 py-2 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        {editingItem ? 'Update Item' : 'Create Item'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rescue Settings Modal */}
      <RescueSettingsModal
        isOpen={isRescueModalOpen}
        onClose={() => setIsRescueModalOpen(false)}
        restaurantId={restaurantId || ''}
        menuItems={items.map(i => ({ 
          id: i.id, 
          name: i.name, 
          price: i.price, 
          category: i.category,
          isAvailable: i.isAvailable,
          maxDailyQuantity: i.maxDailyQuantity 
        }))}
        onSuccess={() => {
          // Refresh items and parent dashboard
          setIsRescueModalOpen(false);
          if (onUpdate) onUpdate();
        }}
      />
    </div>
  );
}
