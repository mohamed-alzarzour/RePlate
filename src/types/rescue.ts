// Types for Nightly Food Rescue feature

export interface RescueItem {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantImage: string;
  menuItemId: string;
  itemName: string;
  itemDescription: string;
  itemImage: string;
  originalPrice: number;
  rescuePrice: number;
  discountPercent: number;
  quantityAvailable: number;
  quantityClaimed: number;
  quantityLeft: number;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  listingEndTime: string;
  timeRemainingMs: number;
  reason: RescueReason;
  distance?: number;
}

export interface RescueResponse {
  success: boolean;
  isRescueHours: boolean;
  currentTime: string;
  rescueWindowStart: string;
  rescueWindowEnd: string;
  items: RescueItem[];
  message?: string;
}

export type RescueReason = 
  | 'END_OF_DAY'
  | 'OVERPRODUCTION'
  | 'EVENT_CANCELLATION'
  | 'APPROACHING_EXPIRY'
  | 'SEASONAL_CLEARANCE'
  | 'OTHER';

export const RESCUE_REASON_LABELS: Record<RescueReason, string> = {
  END_OF_DAY: '🌙 End of Day',
  OVERPRODUCTION: '📦 Extra Made',
  EVENT_CANCELLATION: '🎫 Event Cancelled',
  APPROACHING_EXPIRY: '⏰ Best Before Soon',
  SEASONAL_CLEARANCE: '🍂 Seasonal',
  OTHER: '🍽️ Special',
};
