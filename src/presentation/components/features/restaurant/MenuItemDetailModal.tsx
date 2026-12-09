// Menu Item Detail & Modifiers Customization Modal
'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Minus,
  Flame,
  Clock,
  AlertTriangle,
  Check,
  Sparkles,
  ShoppingBag,
} from 'lucide-react';
import type { SelectedOptionChoice } from '@/presentation/stores/cartStore';

export interface MenuItemChoiceData {
  id: string;
  name: string;
  priceAdd: number;
}

export interface MenuItemOptionData {
  id: string;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  choices: MenuItemChoiceData[];
}

export interface DetailedMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  category: string;
  isAvailable: boolean;
  isPopular?: boolean;
  allergens?: string[];
  dietaryTags?: string[];
  calories?: number | null;
  prepTime?: number | null;
  maxDailyQuantity?: number | null;
  soldCount?: number;
  itemOptions?: MenuItemOptionData[];
}

interface MenuItemDetailModalProps {
  item: DetailedMenuItem | null;
  isOpen: boolean;
  onClose: () => void;
  themeColor?: string;
  discountPercentage?: number;
  onConfirmAdd: (payload: {
    item: DetailedMenuItem;
    effectiveBasePrice: number;
    quantity: number;
    maxQuantity?: number;
    selectedOptions: SelectedOptionChoice[];
    specialInstructions: string;
  }) => void;
}

function formatTag(tag: string): string {
  return tag
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildInitialOptions(item: DetailedMenuItem | null): Record<string, string[]> {
  const initial: Record<string, string[]> = {};
  if (!item) return initial;
  for (const opt of item.itemOptions ?? []) {
    const requiredCount = opt.isRequired ? Math.max(1, opt.minSelect) : opt.minSelect;
    if (requiredCount === 1 && opt.maxSelect === 1 && opt.choices.length > 0) {
      initial[opt.id] = [opt.choices[0].id];
    } else {
      initial[opt.id] = [];
    }
  }
  return initial;
}

export function MenuItemDetailModal({
  item,
  isOpen,
  onClose,
  themeColor = '#16A34A',
  discountPercentage = 0,
  onConfirmAdd,
}: MenuItemDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedByOption, setSelectedByOption] = useState<Record<string, string[]>>(() =>
    buildInitialOptions(item)
  );
  const [specialInstructions, setSpecialInstructions] = useState('');

  const remainingStock = useMemo(() => {
    if (!item || item.maxDailyQuantity === null || item.maxDailyQuantity === undefined) {
      return undefined;
    }
    return Math.max(0, item.maxDailyQuantity - (item.soldCount ?? 0));
  }, [item]);

  const effectiveBasePrice = useMemo(() => {
    if (!item) return 0;
    if (discountPercentage > 0) {
      return Math.round(item.price * (1 - discountPercentage / 100) * 100) / 100;
    }
    return item.price;
  }, [item, discountPercentage]);

  const selectedOptions = useMemo<SelectedOptionChoice[]>(() => {
    if (!item?.itemOptions) return [];
    const list: SelectedOptionChoice[] = [];
    for (const opt of item.itemOptions) {
      const chosenIds = selectedByOption[opt.id] ?? [];
      for (const choice of opt.choices) {
        if (chosenIds.includes(choice.id)) {
          list.push({
            optionId: opt.id,
            optionName: opt.name,
            choiceId: choice.id,
            choiceName: choice.name,
            priceAdd: choice.priceAdd,
          });
        }
      }
    }
    return list;
  }, [item, selectedByOption]);

  const validationError = useMemo(() => {
    if (!item) return null;
    if (!item.isAvailable) return 'This item is currently unavailable.';
    if (remainingStock !== undefined && remainingStock <= 0) return 'Sold out for today.';

    for (const opt of item.itemOptions ?? []) {
      const chosenCount = (selectedByOption[opt.id] ?? []).length;
      const minNeeded = opt.isRequired ? Math.max(1, opt.minSelect) : opt.minSelect;
      if (chosenCount < minNeeded) {
        return `Please select at least ${minNeeded} option${minNeeded > 1 ? 's' : ''} for "${opt.name}".`;
      }
    }
    return null;
  }, [item, selectedByOption, remainingStock]);

  if (!item) return null;

  const optionsTotal = selectedOptions.reduce((sum, c) => sum + c.priceAdd, 0);
  const lineTotal = Math.round((effectiveBasePrice + optionsTotal) * quantity * 100) / 100;
  const maxAllowed = remainingStock !== undefined ? Math.min(50, remainingStock) : 50;

  const handleToggleChoice = (opt: MenuItemOptionData, choiceId: string) => {
    setSelectedByOption((prev) => {
      const current = prev[opt.id] ?? [];
      if (opt.maxSelect <= 1) {
        // Single-select radio behavior
        const isAlreadySelected = current.includes(choiceId);
        const minNeeded = opt.isRequired ? Math.max(1, opt.minSelect) : opt.minSelect;
        if (isAlreadySelected && minNeeded === 0) {
          return { ...prev, [opt.id]: [] };
        }
        return { ...prev, [opt.id]: [choiceId] };
      }

      // Multi-select checkbox behavior
      if (current.includes(choiceId)) {
        return { ...prev, [opt.id]: current.filter((id) => id !== choiceId) };
      }
      if (current.length >= opt.maxSelect) {
        return prev;
      }
      return { ...prev, [opt.id]: [...current, choiceId] };
    });
  };

  const handleSubmit = () => {
    if (validationError) return;
    onConfirmAdd({
      item,
      effectiveBasePrice,
      quantity,
      maxQuantity: remainingStock,
      selectedOptions,
      specialInstructions: specialInstructions.trim(),
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Image Header */}
            <div className="relative h-52 bg-gray-100 flex-shrink-0">
              <div
                className="w-full h-full bg-cover bg-center"
                style={{
                  backgroundImage: `url(${item.imageUrl || '/images/placeholder-food.svg'})`,
                }}
              />
              <button
                type="button"
                aria-label="Close item details"
                onClick={onClose}
                className="absolute top-4 right-4 p-2 bg-white/95 rounded-full shadow-md hover:bg-white transition-colors"
              >
                <X className="w-5 h-5 text-gray-700" />
              </button>

              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                {item.isPopular && (
                  <span className="px-2.5 py-1 bg-amber-500 text-white text-xs font-bold rounded-full flex items-center gap-1 shadow">
                    <Sparkles className="w-3 h-3" /> Popular
                  </span>
                )}
                {discountPercentage > 0 && (
                  <span className="px-2.5 py-1 bg-red-500 text-white text-xs font-bold rounded-full shadow">
                    -{discountPercentage}% Offer
                  </span>
                )}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Title & Meta */}
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-bold text-gray-900">{item.name}</h2>
                  <div className="text-right flex-shrink-0">
                    <span className="text-xl font-bold" style={{ color: themeColor }}>
                      ₺{effectiveBasePrice.toFixed(2)}
                    </span>
                    {discountPercentage > 0 && (
                      <p className="text-xs text-gray-400 line-through">₺{item.price.toFixed(2)}</p>
                    )}
                  </div>
                </div>

                {item.description && (
                  <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">{item.description}</p>
                )}

                {/* Calories, Prep Time, Stock */}
                <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
                  {item.calories ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full font-medium">
                      <Flame className="w-3.5 h-3.5 text-orange-500" />
                      {item.calories} kcal
                    </span>
                  ) : null}
                  {item.prepTime ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full font-medium">
                      <Clock className="w-3.5 h-3.5 text-blue-500" />
                      ~{item.prepTime} min
                    </span>
                  ) : null}
                  {remainingStock !== undefined && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${
                        remainingStock === 0
                          ? 'bg-red-100 text-red-700'
                          : remainingStock <= 5
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {remainingStock === 0 ? 'Sold Out Today' : `${remainingStock} left today`}
                    </span>
                  )}
                </div>

                {/* Dietary Tags */}
                {item.dietaryTags && item.dietaryTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {item.dietaryTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-xs font-medium"
                      >
                        {formatTag(tag)}
                      </span>
                    ))}
                  </div>
                )}

                {/* Allergens Warning */}
                {item.allergens && item.allergens.length > 0 && (
                  <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Allergen Notice:</span> Contains{' '}
                      {item.allergens.join(', ')}.
                    </div>
                  </div>
                )}
              </div>

              {/* Modifiers / Options */}
              {item.itemOptions && item.itemOptions.length > 0 && (
                <div className="space-y-4">
                  {item.itemOptions.map((opt) => {
                    const chosenIds = selectedByOption[opt.id] ?? [];
                    const isSingle = opt.maxSelect <= 1;
                    const minNeeded = opt.isRequired ? Math.max(1, opt.minSelect) : opt.minSelect;
                    const isSatisfied = chosenIds.length >= minNeeded;

                    return (
                      <div
                        key={opt.id}
                        className="border border-gray-100 rounded-xl p-3.5 bg-gray-50/70"
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <div>
                            <h3 className="font-bold text-gray-900 text-sm">{opt.name}</h3>
                            <p className="text-xs text-gray-500">
                              {isSingle
                                ? minNeeded > 0
                                  ? 'Choose 1'
                                  : 'Choose up to 1 (optional)'
                                : minNeeded > 0
                                  ? `Choose ${minNeeded} to ${opt.maxSelect}`
                                  : `Choose up to ${opt.maxSelect} (optional)`}
                            </p>
                          </div>
                          {minNeeded > 0 ? (
                            <span
                              className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                isSatisfied
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {isSatisfied ? 'Selected' : 'Required'}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">Optional</span>
                          )}
                        </div>

                        <div className="space-y-2">
                          {opt.choices.map((choice) => {
                            const selected = chosenIds.includes(choice.id);
                            const atMax = !selected && !isSingle && chosenIds.length >= opt.maxSelect;
                            return (
                              <button
                                key={choice.id}
                                type="button"
                                disabled={atMax}
                                onClick={() => handleToggleChoice(opt, choice.id)}
                                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left text-sm transition-colors ${
                                  selected
                                    ? 'bg-green-50 border-green-500 text-gray-900'
                                    : atMax
                                      ? 'bg-gray-100 border-gray-100 text-gray-400 cursor-not-allowed'
                                      : 'bg-white border-gray-200 text-gray-700 hover:border-green-300'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`w-5 h-5 flex items-center justify-center border ${
                                      isSingle ? 'rounded-full' : 'rounded-md'
                                    } ${
                                      selected
                                        ? 'bg-green-600 border-green-600 text-white'
                                        : 'border-gray-300 bg-white'
                                    }`}
                                  >
                                    {selected && <Check className="w-3.5 h-3.5" />}
                                  </span>
                                  <span className="font-medium">{choice.name}</span>
                                </div>
                                {choice.priceAdd > 0 && (
                                  <span className="text-xs font-semibold text-green-700">
                                    +₺{choice.priceAdd.toFixed(2)}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Special Instructions */}
              <div>
                <label
                  htmlFor="item-instructions"
                  className="block text-sm font-semibold text-gray-900 mb-1.5"
                >
                  Special Instructions{' '}
                  <span className="text-gray-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  id="item-instructions"
                  rows={2}
                  maxLength={300}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="E.g., No onions, sauce on the side, extra spicy..."
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                />
              </div>
            </div>

            {/* Footer CTA */}
            <div className="p-4 border-t border-gray-100 bg-white space-y-2 flex-shrink-0">
              {validationError && (
                <p className="text-xs text-red-600 font-medium text-center">{validationError}</p>
              )}

              <div className="flex items-center gap-3">
                {/* Quantity Stepper */}
                <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2.5 rounded-lg hover:bg-white disabled:opacity-40 transition-colors"
                  >
                    <Minus className="w-4 h-4 text-gray-700" />
                  </button>
                  <span className="w-8 text-center font-bold text-gray-900">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxAllowed}
                    onClick={() => setQuantity((q) => Math.min(maxAllowed, q + 1))}
                    className="p-2.5 rounded-lg hover:bg-white disabled:opacity-40 transition-colors"
                  >
                    <Plus className="w-4 h-4 text-gray-700" />
                  </button>
                </div>

                {/* Add Button */}
                <button
                  type="button"
                  disabled={Boolean(validationError)}
                  onClick={handleSubmit}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 px-5 text-white font-bold rounded-xl shadow-md transition-opacity disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-95"
                  style={{ backgroundColor: themeColor }}
                >
                  <ShoppingBag className="w-4 h-4" />
                  Add to Basket • ₺{lineTotal.toFixed(2)}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
