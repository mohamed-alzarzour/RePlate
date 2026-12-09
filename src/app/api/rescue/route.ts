// API Route: Nightly Food Rescue
// Fetches active rescue items (only available 9 PM - 2 AM)

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';

// Types for the response
interface RescueItem {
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
  reason: string;
  distance?: number;
}

interface RescueResponse {
  success: boolean;
  isRescueHours: boolean;
  currentTime: string;
  rescueWindowStart: string;
  rescueWindowEnd: string;
  items: RescueItem[];
  message?: string;
}

// Check if current time is within rescue hours (9 PM - 2 AM)
function isWithinRescueHours(): { isActive: boolean; windowStart: Date; windowEnd: Date } {
  const now = new Date();
  const currentHour = now.getHours();
  
  // Rescue hours: 21:00 (9 PM) to 02:00 (2 AM next day)
  const isActive = currentHour >= 21 || currentHour < 2;
  
  // Calculate window start and end times
  const windowStart = new Date(now);
  const windowEnd = new Date(now);
  
  if (currentHour >= 21) {
    // After 9 PM - window started today
    windowStart.setHours(21, 0, 0, 0);
    windowEnd.setDate(windowEnd.getDate() + 1);
    windowEnd.setHours(2, 0, 0, 0);
  } else if (currentHour < 2) {
    // Before 2 AM - window started yesterday
    windowStart.setDate(windowStart.getDate() - 1);
    windowStart.setHours(21, 0, 0, 0);
    windowEnd.setHours(2, 0, 0, 0);
  } else {
    // Outside rescue hours - show next window
    windowStart.setHours(21, 0, 0, 0);
    windowEnd.setDate(windowEnd.getDate() + 1);
    windowEnd.setHours(2, 0, 0, 0);
  }
  
  return { isActive, windowStart, windowEnd };
}

// Calculate time remaining until listing ends
function calculateTimeRemaining(endTime: Date): number {
  const now = new Date();
  return Math.max(0, endTime.getTime() - now.getTime());
}



export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const latitude = parseFloat(searchParams.get('lat') || '0');
    const longitude = parseFloat(searchParams.get('lng') || '0');
    const radiusKm = parseFloat(searchParams.get('radius') || '10');
    
    const { isActive, windowStart, windowEnd } = isWithinRescueHours();
    const now = new Date();
    
    // Base response
    const response: RescueResponse = {
      success: true,
      isRescueHours: isActive,
      currentTime: now.toISOString(),
      rescueWindowStart: windowStart.toISOString(),
      rescueWindowEnd: windowEnd.toISOString(),
      items: [],
    };
    
    if (!isActive) {
      response.message = 'Nightly Food Rescue is available from 9 PM to 2 AM. Check back later!';
      return NextResponse.json(response);
    }
    
    // Fetch active items from DB
    const items = await prisma.nightlyRescueItem.findMany({
      where: {
        status: 'ACTIVE',
        // listingStartTime: { lte: now }, // Logic handled by isRescueHours mainly, but safe to add
        // listingEndTime: { gt: now },
        quantityAvailable: { gt: prisma.nightlyRescueItem.fields.quantityClaimed }
      },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            latitude: true,
            longitude: true
          }
        },
        menuItem: {
          select: {
            id: true,
            name: true,
            description: true,
            imageUrl: true,
            price: true // original price
          }
        }
      },
      orderBy: { listingEndTime: 'asc' },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mappedItems: RescueItem[] = items.map((item: any) => {
      // Calculate distance if lat/lng provided
      let distance: number | undefined;
      if (latitude && longitude && item.restaurant.latitude && item.restaurant.longitude) {
        // Haversine formula
        const R = 6371; // km
        const dLat = (item.restaurant.latitude - latitude) * Math.PI / 180;
        const dLon = (item.restaurant.longitude - longitude) * Math.PI / 180;
        const a = 
          Math.sin(dLat/2) * Math.sin(dLat/2) +
          Math.cos(latitude * Math.PI / 180) * Math.cos(item.restaurant.latitude * Math.PI / 180) * 
          Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        distance = R * c;
      }

      return {
        id: item.id,
        restaurantId: item.restaurant.id,
        restaurantName: item.restaurant.name,
        restaurantImage: item.restaurant.imageUrl || '/images/placeholder-restaurant.svg',
        menuItemId: item.menuItem.id,
        itemName: item.menuItem.name,
        itemDescription: item.menuItem.description || '',
        itemImage: item.menuItem.imageUrl || item.restaurant.imageUrl || '/images/placeholder-food.svg',
        originalPrice: item.originalPrice,
        rescuePrice: item.rescuePrice,
        discountPercent: item.discountPercent,
        quantityAvailable: item.quantityAvailable,
        quantityClaimed: item.quantityClaimed,
        quantityLeft: item.quantityAvailable - item.quantityClaimed,
        pickupWindowStart: item.pickupWindowStart.toISOString(),
        pickupWindowEnd: item.pickupWindowEnd.toISOString(),
        listingEndTime: item.listingEndTime.toISOString(),
        timeRemainingMs: calculateTimeRemaining(item.listingEndTime),
        reason: item.reason,
        distance: distance
      };
    }).filter(i => radiusKm <= 0 || (i.distance !== undefined && i.distance <= radiusKm)); // Filter by radius

    response.items = mappedItems.sort((a, b) => a.timeRemainingMs - b.timeRemainingMs);
    
    return NextResponse.json(response);
  } catch (error) {
    console.error('Error fetching rescue items:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch rescue items' },
      { status: 500 }
    );
  }
}
