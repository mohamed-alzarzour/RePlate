// Menu Management Pro - zodResolver, Options/Modifiers builder, Dietary/Allergens, Rescue trigger
'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Search,
  Loader2,
  Check,
  AlertTriangle,
  Sparkles,
  SlidersHorizontal,
  Clock,
  Flame,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { RescueSettingsModal } from './RescueSettingsModal';
import { DualImageInput } from '../../common/DualImageInput';

export interface ModifierChoiceDraft {
  name: string;
  priceAdd: number;
}

export interface ModifierGroupDraft {
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  choices: ModifierChoiceDraft[];
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
  ingredients?: string | null;
  nutritionInfo?: string | null;
  maxDailyQuantity?: number | null;
  soldCount?: number;
  calories?: number | null;
  prepTime?: number | null;
  allergens?: string[];
  dietaryTags?: string[];
  itemOptions?: Array<{
    id?: string;
    name: string;
    isRequired: boolean;
    minSelect: number;
    maxSelect: number;
    choices: Array<{ id?: string; name: string; priceAdd: number }>;
  }>;
  nightlyRescueItems?: Array<{ id: string; status: string; discountPercent?: number }>;
  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

const DEFAULT_CATEGORIES = [
  'Main Course',
  'Starters',
  'Kebabs & Grill',
  'Burgers',
  'Pizza',
  'Salads',
  'Sides',
  'Desserts',
  'Drinks',
  'Healthy',
  'Traditional',
];

const ALLERGEN_OPTIONS = [
  'GLUTEN',
  'MILK',
  'EGGS',
  'TREE_NUTS',
  'PEANUTS',
  'SESAME',
  'SOY',
  'FISH',
  'SHELLFISH',
  'WHEAT',
  'MUSTARD',
] as const;

const DIETARY_OPTIONS = [
  'HALAL',
  'VEGETARIAN',
  'VEGAN',
  'GLUTEN_FREE',
  'DAIRY_FREE',
  'NUT_FREE',
  'ORGANIC',
  'HIGH_PROTEIN',
  'LOW_CARB',
  'SUGAR_FREE',
] as const;

const menuItemSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(1000),
  price: z
    .number({ message: 'Enter a valid price' })
    .min(0.01, 'Price must be greater than ₺0.00'),
  category: z.string().min(1, 'Select a category'),
  ingredients: z.string().optional(),
  nutritionInfo: z.string().optional(),
  maxDailyQuantity: z.union([z.number().int().min(1), z.nan()]).optional(),
  calories: z.union([z.number().int().min(0), z.nan()]).optional(),
  prepTime: z.union([z.number().int().min(1).max(240), z.nan()]).optional(),
  isAvailable: z.boolean(),
});

type MenuItemFormData = z.infer<typeof menuItemSchema>;

export interface MenuModRequestFeedback {
  id: string;
  type: string;
  status: string;
  adminNote: string | null;
  relatedMenuItemId: string | null;
  updatedAt: string;
}

interface MenuManagementProps {
  restaurantId?: string;
  initialItems?: MenuItem[];
  availableCategories?: string[];
  menuModificationRequests?: MenuModRequestFeedback[];
  onUpdate?: () => void;
}

export function MenuManagement({
  restaurantId,
  initialItems = [],
  availableCategories = [],
  menuModificationRequests = [],
  onUpdate,
}: MenuManagementProps) {
  const [items, setItems] = useState<MenuItem[]>(initialItems);
  const [prevInitialItems, setPrevInitialItems] = useState<MenuItem[]>(initialItems);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isRescueModalOpen, setIsRescueModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );

  // Extended state outside scalar RHF inputs
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [itemOptions, setItemOptions] = useState<ModifierGroupDraft[]>([]);

  if (initialItems !== prevInitialItems) {
    setPrevInitialItems(initialItems);
    setItems(initialItems);
  }

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<MenuItemFormData>({
    resolver: zodResolver(menuItemSchema),
    defaultValues: {
      name: '',
      description: '',
      price: 0,
      category: availableCategories[0] || 'Main Course',
      ingredients: '',
      nutritionInfo: '',
      isAvailable: true,
    },
  });

  const categories = availableCategories.length > 0 ? availableCategories : DEFAULT_CATEGORIES;

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = !selectedCategory || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const openAddModal = () => {
    setEditingItem(null);
    setUploadedImageUrl(null);
    setAllergens([]);
    setDietaryTags([]);
    setItemOptions([]);
    setFeedback(null);
    reset({
      name: '',
      description: '',
      price: 0,
      category: categories[0] || 'Main Course',
      ingredients: '',
      nutritionInfo: '',
      maxDailyQuantity: Number.NaN,
      calories: Number.NaN,
      prepTime: Number.NaN,
      isAvailable: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setUploadedImageUrl(item.imageUrl || null);
    setAllergens(item.allergens || []);
    setDietaryTags(item.dietaryTags || []);
    setItemOptions(
      (item.itemOptions || []).map((opt) => ({
        name: opt.name,
        isRequired: opt.isRequired,
        minSelect: opt.minSelect,
        maxSelect: opt.maxSelect,
        choices: opt.choices.map((c) => ({ name: c.name, priceAdd: c.priceAdd })),
      }))
    );
    setFeedback(null);
    reset({
      name: item.name,
      description: item.description,
      price: item.price,
      category: item.category,
      ingredients: item.ingredients || '',
      nutritionInfo: item.nutritionInfo || '',
      maxDailyQuantity: item.maxDailyQuantity ?? Number.NaN,
      calories: item.calories ?? Number.NaN,
      prepTime: item.prepTime ?? Number.NaN,
      isAvailable: item.isAvailable,
    });
    setIsModalOpen(true);
  };

  const addOptionGroup = () => {
    setItemOptions((prev) => [
      ...prev,
      {
        name: 'Size',
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        choices: [
          { name: 'Regular', priceAdd: 0 },
          { name: 'Large', priceAdd: 30 },
        ],
      },
    ]);
  };

  const updateOptionGroup = (idx: number, patch: Partial<ModifierGroupDraft>) => {
    setItemOptions((prev) => prev.map((g, i) => (i === idx ? { ...g, ...patch } : g)));
  };

  const removeOptionGroup = (idx: number) => {
    setItemOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const addChoice = (groupIdx: number) => {
    setItemOptions((prev) =>
      prev.map((g, i) =>
        i === groupIdx ? { ...g, choices: [...g.choices, { name: '', priceAdd: 0 }] } : g
      )
    );
  };

  const updateChoice = (
    groupIdx: number,
    choiceIdx: number,
    patch: Partial<ModifierChoiceDraft>
  ) => {
    setItemOptions((prev) =>
      prev.map((g, i) =>
        i === groupIdx
          ? {
              ...g,
              choices: g.choices.map((c, ci) => (ci === choiceIdx ? { ...c, ...patch } : c)),
            }
          : g
      )
    );
  };

  const removeChoice = (groupIdx: number, choiceIdx: number) => {
    setItemOptions((prev) =>
      prev.map((g, i) =>
        i === groupIdx ? { ...g, choices: g.choices.filter((_, ci) => ci !== choiceIdx) } : g
      )
    );
  };

  const onSubmit = async (data: MenuItemFormData) => {
    if (!restaurantId) {
      setFeedback({ type: 'error', text: 'Restaurant ID missing. Refresh the dashboard.' });
      return;
    }

    const sanitizedOptions = itemOptions
      .map((g) => ({
        name: g.name.trim(),
        isRequired: g.isRequired,
        minSelect: g.isRequired ? Math.max(1, g.minSelect) : g.minSelect,
        maxSelect: Math.max(1, g.maxSelect),
        choices: g.choices
          .filter((c) => c.name.trim().length > 0)
          .map((c) => ({ name: c.name.trim(), priceAdd: Math.max(0, Number(c.priceAdd) || 0) })),
      }))
      .filter((g) => g.name.length > 0 && g.choices.length > 0);

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const fullPayload = {
        name: data.name,
        description: data.description,
        price: Number(data.price),
        category: data.category,
        imageUrl: uploadedImageUrl || null,
        ingredients: data.ingredients || null,
        nutritionInfo: data.nutritionInfo || null,
        maxDailyQuantity:
          typeof data.maxDailyQuantity === 'number' && !Number.isNaN(data.maxDailyQuantity)
            ? data.maxDailyQuantity
            : null,
        calories:
          typeof data.calories === 'number' && !Number.isNaN(data.calories) ? data.calories : null,
        prepTime:
          typeof data.prepTime === 'number' && !Number.isNaN(data.prepTime) ? data.prepTime : null,
        allergens,
        dietaryTags,
        itemOptions: sanitizedOptions,
        isAvailable: data.isAvailable,
        restaurantId,
      };

      // Diff only changed fields when updating an already APPROVED item so instant operational edits (e.g. stock/availability) never queue redundant admin approvals
      let payload: Record<string, unknown> = fullPayload;
      if (editingItem && editingItem.approvalStatus === 'APPROVED') {
        const diff: Record<string, unknown> = { restaurantId };
        if (fullPayload.name !== editingItem.name) diff.name = fullPayload.name;
        if (fullPayload.description !== editingItem.description) {
          diff.description = fullPayload.description;
        }
        if (fullPayload.price !== editingItem.price) diff.price = fullPayload.price;
        if (fullPayload.category !== editingItem.category) diff.category = fullPayload.category;
        if ((fullPayload.imageUrl ?? null) !== (editingItem.imageUrl ?? null)) {
          diff.imageUrl = fullPayload.imageUrl;
        }
        if ((fullPayload.ingredients ?? null) !== (editingItem.ingredients ?? null)) {
          diff.ingredients = fullPayload.ingredients;
        }
        if ((fullPayload.nutritionInfo ?? null) !== (editingItem.nutritionInfo ?? null)) {
          diff.nutritionInfo = fullPayload.nutritionInfo;
        }
        if ((fullPayload.maxDailyQuantity ?? null) !== (editingItem.maxDailyQuantity ?? null)) {
          diff.maxDailyQuantity = fullPayload.maxDailyQuantity;
        }
        if ((fullPayload.calories ?? null) !== (editingItem.calories ?? null)) {
          diff.calories = fullPayload.calories;
        }
        if ((fullPayload.prepTime ?? null) !== (editingItem.prepTime ?? null)) {
          diff.prepTime = fullPayload.prepTime;
        }
        if (JSON.stringify(fullPayload.allergens) !== JSON.stringify(editingItem.allergens || [])) {
          diff.allergens = fullPayload.allergens;
        }
        if (
          JSON.stringify(fullPayload.dietaryTags) !== JSON.stringify(editingItem.dietaryTags || [])
        ) {
          diff.dietaryTags = fullPayload.dietaryTags;
        }
        const prevOptionsNormalized = (editingItem.itemOptions || []).map((o) => ({
          name: o.name,
          isRequired: o.isRequired,
          minSelect: o.minSelect,
          maxSelect: o.maxSelect,
          choices: o.choices.map((c) => ({ name: c.name, priceAdd: c.priceAdd })),
        }));
        if (JSON.stringify(sanitizedOptions) !== JSON.stringify(prevOptionsNormalized)) {
          diff.itemOptions = sanitizedOptions;
        }
        if (fullPayload.isAvailable !== editingItem.isAvailable) {
          diff.isAvailable = fullPayload.isAvailable;
        }
        payload = diff;
      }

      const res = editingItem
        ? await fetch(`/api/restaurant/menu/${editingItem.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/restaurant/menu', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fullPayload),
          });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Failed to save menu item');
      }

      if (result.pendingApproval) {
        setFeedback({
          type: 'info',
          text: 'Changes submitted for Admin Approval! Your live item remains unchanged until reviewed.',
        });
      } else {
        setFeedback({
          type: 'success',
          text: editingItem
            ? 'Menu item updated.'
            : 'New menu item created and submitted for Admin Approval.',
        });
      }

      setIsModalOpen(false);
      onUpdate?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save menu item',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleAvailability = useCallback(async (item: MenuItem) => {
    const nextState = !item.isAvailable;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isAvailable: nextState } : i))
    );
    try {
      const res = await fetch(`/api/restaurant/menu/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAvailable: nextState }),
      });
      if (!res.ok) throw new Error('Failed to toggle availability');
    } catch {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !nextState } : i))
      );
    }
  }, []);

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/restaurant/menu/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
        setItems((prev) => prev.filter((item) => item.id !== id));
        setDeleteConfirm(null);
        onUpdate?.();
      } catch {
        setFeedback({ type: 'error', text: 'Failed to delete menu item' });
      }
    },
    [onUpdate]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Menu Management</h2>
          <p className="text-sm text-gray-500">
            Manage dishes, customizable modifiers, dietary labels, and Nightly Rescue deals
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setIsRescueModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-xl font-semibold text-sm hover:bg-green-700 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Nightly Rescue
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-xl font-semibold text-sm hover:from-orange-600 hover:to-red-600 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Menu Item
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center justify-between ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : feedback.type === 'info'
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : 'bg-green-50 border-green-200 text-green-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Category Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search menu items..."
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Menu Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">
          <p className="font-semibold text-gray-900 mb-1">No menu items found</p>
          <p className="text-sm">Add your first dish or clear your search filter.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const modReq = menuModificationRequests.find((r) => r.relatedMenuItemId === item.id);
            const showActionBanner =
              item.approvalStatus === 'REJECTED' ||
              modReq?.status === 'CHANGES_REQUESTED' ||
              (item.approvalStatus === 'APPROVED' && modReq?.status === 'PENDING');
            return (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col"
            >
              <div className="h-36 bg-gray-100 relative overflow-hidden">
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs">
                    No photo
                  </div>
                )}
                <div className="absolute top-2 left-2 flex gap-1.5">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-gray-800">
                    {item.category}
                  </span>
                  {item.approvalStatus === 'PENDING' && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                      Pending Review
                    </span>
                  )}
                  {item.approvalStatus === 'REJECTED' && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">
                      Rejected
                    </span>
                  )}
                  {item.approvalStatus === 'APPROVED' && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-100 text-green-700">
                      Approved
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-gray-900">{item.name}</h3>
                    <span className="font-bold text-orange-600 shrink-0">
                      ₺{item.price.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{item.description}</p>

                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {item.itemOptions && item.itemOptions.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full text-[11px] font-medium">
                        <SlidersHorizontal className="w-3 h-3" />
                        {item.itemOptions.length} option group{item.itemOptions.length > 1 ? 's' : ''}
                      </span>
                    )}
                    {item.calories && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[11px]">
                        <Flame className="w-3 h-3" /> {item.calories} kcal
                      </span>
                    )}
                    {item.prepTime && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[11px]">
                        <Clock className="w-3 h-3" /> {item.prepTime}m
                      </span>
                    )}
                    {item.dietaryTags?.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-semibold"
                      >
                        {tag.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>

                  {showActionBanner && (
                    <div
                      className={`mt-2.5 p-2.5 rounded-xl border text-[11px] space-y-1.5 ${
                        item.approvalStatus === 'REJECTED'
                          ? 'bg-red-50 border-red-200 text-red-800'
                          : modReq?.status === 'CHANGES_REQUESTED'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-blue-50 border-blue-200 text-blue-800'
                      }`}
                    >
                      <p className="font-bold">
                        {item.approvalStatus === 'REJECTED'
                          ? 'Admin Rejected — Revision Needed'
                          : modReq?.status === 'CHANGES_REQUESTED'
                            ? 'Admin Requested Changes'
                            : 'Menu Edit Pending Admin Review'}
                      </p>
                      {modReq?.adminNote && (
                        <p className="leading-snug opacity-95">{modReq.adminNote}</p>
                      )}
                      {(item.approvalStatus === 'REJECTED' ||
                        modReq?.status === 'CHANGES_REQUESTED') && (
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-current rounded-lg font-bold hover:opacity-90"
                        >
                          <Pencil className="w-3 h-3" />
                          Fix &amp; Resubmit
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => toggleAvailability(item)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      item.isAvailable
                        ? 'bg-green-100 text-green-700 hover:bg-green-200'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {item.isAvailable ? 'In Stock' : 'Sold Out'}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      aria-label={`Edit ${item.name}`}
                      className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirm(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
            >
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
                  </h3>
                  {editingItem?.approvalStatus === 'APPROVED' && (
                    <p className="text-xs text-amber-700">
                      Content &amp; price changes on approved dishes go through Admin Approval.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 hover:bg-gray-100 rounded-lg"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>

              <form
                onSubmit={handleSubmit(onSubmit)}
                className="p-6 space-y-5 overflow-y-auto flex-1"
              >
                <DualImageInput
                  label="Dish Photo"
                  value={uploadedImageUrl}
                  onChange={setUploadedImageUrl}
                  endpoint="menuItemImage"
                />

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Item Name *
                    </label>
                    <input
                      {...register('name')}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                      placeholder="e.g., Adana Kebap"
                    />
                    {errors.name && (
                      <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Category *
                    </label>
                    <select
                      {...register('category')}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    {errors.category && (
                      <p className="text-xs text-red-600 mt-1">{errors.category.message}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description *
                  </label>
                  <textarea
                    {...register('description')}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm resize-none"
                    placeholder="Describe taste, portion size, and sides..."
                  />
                  {errors.description && (
                    <p className="text-xs text-red-600 mt-1">{errors.description.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Price (₺) *
                    </label>
                    <input
                      type="number"
                      step="0.50"
                      {...register('price', { valueAsNumber: true })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                    {errors.price && (
                      <p className="text-xs text-red-600 mt-1">{errors.price.message}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Daily Stock Cap
                    </label>
                    <input
                      type="number"
                      min={1}
                      {...register('maxDailyQuantity', { valueAsNumber: true })}
                      placeholder="Unlimited"
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Calories (kcal)
                    </label>
                    <input
                      type="number"
                      min={0}
                      {...register('calories', { valueAsNumber: true })}
                      placeholder="e.g., 550"
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Prep Time (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      {...register('prepTime', { valueAsNumber: true })}
                      placeholder="e.g., 20"
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Ingredients
                  </label>
                  <input
                    {...register('ingredients')}
                    placeholder="Minced lamb, red pepper flakes, lavash bread, grilled tomato..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                  />
                </div>

                {/* Dietary Tags */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">
                    Dietary Tags
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DIETARY_OPTIONS.map((tag) => {
                      const active = dietaryTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setDietaryTags((prev) =>
                              prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300'
                          }`}
                        >
                          {tag.replace(/_/g, ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Allergens */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">
                    Allergens Warning
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((alg) => {
                      const active = allergens.includes(alg);
                      return (
                        <button
                          key={alg}
                          type="button"
                          onClick={() =>
                            setAllergens((prev) =>
                              prev.includes(alg) ? prev.filter((a) => a !== alg) : [...prev, alg]
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                            active
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-amber-300'
                          }`}
                        >
                          {alg.replace(/_/g, ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Options / Modifiers Builder */}
                <div className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50/50">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">
                        Customization Options &amp; Modifiers
                      </h4>
                      <p className="text-xs text-gray-500">
                        Add size choices, spice levels, sauces, or paid extras
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addOptionGroup}
                      className="px-3 py-1.5 bg-gray-900 text-white rounded-lg text-xs font-semibold hover:bg-gray-800 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Group
                    </button>
                  </div>

                  {itemOptions.map((group, gIdx) => (
                    <div
                      key={gIdx}
                      className="bg-white border border-gray-200 rounded-xl p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={group.name}
                          onChange={(e) => updateOptionGroup(gIdx, { name: e.target.value })}
                          placeholder="Group name (e.g., Portion Size)"
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-medium"
                        />
                        <label className="inline-flex items-center gap-1 text-xs text-gray-600">
                          <input
                            type="checkbox"
                            checked={group.isRequired}
                            onChange={(e) =>
                              updateOptionGroup(gIdx, {
                                isRequired: e.target.checked,
                                minSelect: e.target.checked ? 1 : 0,
                              })
                            }
                          />
                          Required
                        </label>
                        <div className="flex items-center gap-1 text-xs text-gray-600">
                          <span>Max:</span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={group.maxSelect}
                            onChange={(e) =>
                              updateOptionGroup(gIdx, {
                                maxSelect: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-12 px-1.5 py-1 border rounded text-xs text-center"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeOptionGroup(gIdx)}
                          className="p-1 text-red-500 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1.5 pl-2 border-l-2 border-orange-200">
                        {group.choices.map((ch, cIdx) => (
                          <div key={cIdx} className="flex items-center gap-2">
                            <input
                              value={ch.name}
                              onChange={(e) => updateChoice(gIdx, cIdx, { name: e.target.value })}
                              placeholder="Choice name (e.g., Double Meat)"
                              className="flex-1 px-2.5 py-1 border border-gray-200 rounded-lg text-xs"
                            />
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-gray-500">+₺</span>
                              <input
                                type="number"
                                min={0}
                                step="1"
                                value={ch.priceAdd}
                                onChange={(e) =>
                                  updateChoice(gIdx, cIdx, {
                                    priceAdd: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 px-2 py-1 border border-gray-200 rounded-lg text-xs"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => removeChoice(gIdx, cIdx)}
                              disabled={group.choices.length <= 1}
                              className="p-1 text-gray-400 hover:text-red-500 disabled:opacity-30"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addChoice(gIdx)}
                          className="text-xs text-orange-600 hover:text-orange-700 font-medium inline-flex items-center gap-1 pt-1"
                        >
                          <Plus className="w-3 h-3" /> Add Choice
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" {...register('isAvailable')} className="rounded" />
                  Currently available for ordering
                </label>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    {editingItem ? 'Save Changes' : 'Submit Item'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-center">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto mb-3" />
            <h3 className="font-bold text-gray-900 mb-1">Delete Menu Item?</h3>
            <p className="text-sm text-gray-500 mb-5">
              This dish and its modifier options will be permanently removed.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-2 border border-gray-200 rounded-xl text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteConfirm)}
                className="flex-1 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rescue Settings Modal */}
      {restaurantId && (
        <RescueSettingsModal
          isOpen={isRescueModalOpen}
          onClose={() => setIsRescueModalOpen(false)}
          restaurantId={restaurantId}
          menuItems={items}
          onSuccess={() => {
            setIsRescueModalOpen(false);
            onUpdate?.();
          }}
        />
      )}
    </div>
  );
}
