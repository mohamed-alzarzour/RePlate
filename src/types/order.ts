// Order-related type definitions

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface OrderDTO {
  id: string;
  customerName: string;
  restaurantName: string;
  items: OrderItemDTO[];
  status: OrderStatus;
  subtotal: string;
  deliveryFee: string;
  tax: string;
  total: string;
  deliveryAddress: string;
  estimatedDeliveryTime?: string;
  createdAt: string;
}

export interface OrderItemDTO {
  name: string;
  quantity: number;
  price: string;
  specialInstructions?: string;
}

export interface CreateOrderRequestDTO {
  restaurantId: string;
  items: {
    menuItemId: string;
    quantity: number;
    specialInstructions?: string;
  }[];
  deliveryAddress: string;
  deliveryLatitude: number;
  deliveryLongitude: number;
  specialInstructions?: string;
}
