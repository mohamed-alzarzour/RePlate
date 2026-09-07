import { z } from 'zod';

// Auth validations
export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  phoneNumber: z.string()
    .min(10, 'Phone number must be at least 10 digits')
    .regex(/^(\+?90|0)?[5][0-9]{9}$|^\+?[1-9]\d{9,14}$/, 'Please enter a valid phone number'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

// Address validation
export const addressSchema = z.object({
  street: z.string().min(5, 'Street address is required'),
  apartment: z.string().optional(),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  zipCode: z.string().regex(/^\d{5}(-\d{4})?$/, 'Invalid ZIP code'),
  country: z.string().default('USA'),
});

// Order validation
export const createOrderSchema = z.object({
  restaurantId: z.string().cuid(),
  items: z.array(z.object({
    menuItemId: z.string().cuid(),
    quantity: z.number().int().positive(),
    specialInstructions: z.string().optional(),
  })).min(1, 'Order must contain at least one item'),
  deliveryAddress: z.string().min(10, 'Valid delivery address is required'),
  deliveryLatitude: z.number().min(-90).max(90),
  deliveryLongitude: z.number().min(-180).max(180),
  specialInstructions: z.string().max(500).optional(),
});

// Food Rescue validation
export const createFoodRescueSchema = z.object({
  menuItemId: z.string().cuid(),
  rescuePrice: z.number().positive('Rescue price must be positive'),
  quantity: z.number().int().positive('Quantity must be at least 1'),
  availableFrom: z.string().datetime(),
  availableUntil: z.string().datetime(),
  reason: z.enum(['end_of_day', 'overproduction', 'event_cancellation', 'approaching_best_before', 'other']),
});

// Restaurant validation
export const createRestaurantSchema = z.object({
  name: z.string().min(2, 'Restaurant name is required'),
  description: z.string().min(20, 'Description must be at least 20 characters'),
  address: z.string().min(10, 'Address is required'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  cuisine: z.array(z.string()).min(1, 'Select at least one cuisine type'),
});

// Menu Item validation
export const createMenuItemSchema = z.object({
  name: z.string().min(2, 'Item name is required'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  price: z.number().positive('Price must be positive'),
  category: z.string().min(2, 'Category is required'),
  allergens: z.array(z.string()).optional(),
});

// Types
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type CreateFoodRescueInput = z.infer<typeof createFoodRescueSchema>;
export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
