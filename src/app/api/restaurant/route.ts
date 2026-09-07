// Restaurant API Route - Get/Update restaurant data
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

// GET - Fetch restaurant for logged-in user
export async function GET() {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Find restaurant owned by this user
    const restaurant = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
      include: {
        menuItems: {
           include: {
               nightlyRescueItems: {
                   where: { status: { in: ['ACTIVE', 'SCHEDULED'] } },
                   orderBy: { createdAt: 'desc' },
                   take: 1
               }
           }
        },
        operatingHours: true,
        // Removed separate nightlyRescueItems fetch as it's now nested
        // nightlyRescueItems: ...
      },
    });

    if (!restaurant) {
      return NextResponse.json({ 
        restaurant: null, 
        needsSetup: true 
      });
    }

    // Dynamic check: Rescue mode is active ONLY if there are rescue items
    const hasActiveRescueItems = restaurant.menuItems.some((item: any) => item.nightlyRescueItems && item.nightlyRescueItems.length > 0);
    
    // Check for pending info updates
    const pendingRequest = await prisma.modificationRequest.findFirst({
      where: {
        restaurantId: restaurant.id,
        type: 'INFO_UPDATE',
        status: { in: ['PENDING', 'CHANGES_REQUESTED'] }
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, adminNote: true, data: true }
    });
    
    // Return restaurant with computed status
    return NextResponse.json({ 
      restaurant: {
        ...restaurant,
        isRescueActive: hasActiveRescueItems
      },
      pendingRequest
    });

  } catch (error) {
    console.error('Get restaurant error details:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Failed to fetch restaurant', details: errorMessage }, { status: 500 });
  }
}

// Update schema
const operatingHoursSchema = z.object({
  day: z.string(),
  openTime: z.string(),
  closeTime: z.string(),
  isClosed: z.boolean(),
});

const updateRestaurantSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  phone: z.string().optional(),
  isRescueActive: z.boolean().optional(),
  cuisineTypes: z.array(z.string()).optional(),
  enabledCategories: z.array(z.string()).optional(),
  coverImage: z.string().optional().nullable().or(z.literal('')),
  themeColor: z.string().optional().nullable().or(z.literal('')),
  operatingHours: z.array(operatingHoursSchema).optional(),
  address: z.object({
    street: z.string(),
    buildingNo: z.string().optional(),
    floor: z.string().optional(),
    suite: z.string().optional(),
    city: z.string(),
    state: z.string(),
    zipCode: z.string(),
    country: z.string(),
  }).optional(),
});

// PATCH - Update restaurant
export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = updateRestaurantSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    // Find restaurant owned by this user
    const restaurant = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    // Intercept sensitive updates
    // Address components are all considered sensitive
    const sensitiveFields = ['name', 'phone', 'address', 'description', 'operatingHours'];
    const hasSensitiveUpdates = Object.keys(validated.data).some(key => 
      sensitiveFields.includes(key) && validated.data[key as keyof typeof validated.data] !== undefined
    );

    let pendingRequest = null;

    if (hasSensitiveUpdates) {
       // Extract sensitive data
       const modificationData: any = {};
       const originalData: any = {};
       const directUpdateData: any = { ...validated.data };

       if (validated.data.name) { 
           modificationData.name = validated.data.name; 
           originalData.name = restaurant.name;
           delete directUpdateData.name; 
       }
       if (validated.data.phone) { 
           modificationData.phone = validated.data.phone; 
           originalData.phone = restaurant.phone;
           delete directUpdateData.phone; 
       }
       if (validated.data.description) { 
           modificationData.description = validated.data.description; 
           originalData.description = restaurant.description;
           delete directUpdateData.description; 
       }
       if (validated.data.address) { 
           // Store granular address in modificationData flattened or as object?
           // Frontend sends object { street, buildingNo... }
           // Schema expects separate fields.
           // We should probably flatten for the DB update later, but store as object in Request 'data' JSON.
           modificationData.address = validated.data.address; // Store as object in JSON
           
           originalData.address = {
               street: restaurant.address,
               buildingNo: restaurant.buildingNo,
               floor: restaurant.floor,
               suite: restaurant.suite,
               city: restaurant.city,
               state: restaurant.state,
               zipCode: restaurant.zipCode,
               country: restaurant.country
           };
           delete directUpdateData.address; 
       }
       if (validated.data.operatingHours) { 
           modificationData.operatingHours = validated.data.operatingHours; 
           delete directUpdateData.operatingHours; 
       }

       // Check if there is an existing request with PENDING or CHANGES_REQUESTED to update
       const existingRequest = await prisma.modificationRequest.findFirst({
           where: { 
               restaurantId: restaurant.id, 
               type: 'INFO_UPDATE', 
               status: { in: ['PENDING', 'CHANGES_REQUESTED'] } 
           }
       });

       if (existingRequest) {
           // Merge new data with existing data
           const newData = { ...existingRequest.data as object, ...modificationData };
           
           pendingRequest = await prisma.modificationRequest.update({
               where: { id: existingRequest.id },
               data: {
                   data: newData,
                   status: 'PENDING', // Reset to PENDING if it was CHANGES_REQUESTED
                   adminNote: existingRequest.status === 'CHANGES_REQUESTED' ? null : existingRequest.adminNote, // Clear note only if re-submitting
               }
           });
       } else {
            // Create Modification Request
            pendingRequest = await prisma.modificationRequest.create({
                data: {
                restaurantId: restaurant.id,
                type: 'INFO_UPDATE',
                data: modificationData,
                originalData: originalData,
                targetCity: restaurant.city,
                status: 'PENDING'
                }
            });
       }
       
       // Update non-sensitive fields
        await prisma.restaurant.update({
            where: { id: restaurant.id },
            data: {
                ...(directUpdateData.isRescueActive !== undefined && { isRescueActive: directUpdateData.isRescueActive }),
                ...(directUpdateData.enabledCategories && { enabledCategories: directUpdateData.enabledCategories }),
                coverImage: directUpdateData.coverImage || undefined,
                themeColor: directUpdateData.themeColor || undefined,
            },
        });
        
       return NextResponse.json({ 
           success: true, 
           pendingApproval: true, 
           message: 'Changes submitted for Admin Approval',
           modificationId: pendingRequest.id 
       });
    }

    // Standard update (no sensitive fields)
    const updatedRestaurant = await prisma.restaurant.update({
      where: { id: restaurant.id },
      data: {
        ...(validated.data.isRescueActive !== undefined && { isRescueActive: validated.data.isRescueActive }),
        ...(validated.data.enabledCategories && { enabledCategories: validated.data.enabledCategories }),
        coverImage: validated.data.coverImage || null,
        themeColor: validated.data.themeColor || null,
      },
      include: {
        menuItems: true,
        operatingHours: true,
      },
    });

    return NextResponse.json({ restaurant: updatedRestaurant });

  } catch (error) {
    console.error('Update restaurant error details:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Failed to update restaurant', details: errorMessage }, { status: 500 });
  }
}

// POST - Create new restaurant (for setup)
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user is a restaurant owner
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Not authorized to create restaurants' }, { status: 403 });
    }

    // Check if user already has a restaurant
    const existing = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
    });

    if (existing) {
      return NextResponse.json({ error: 'Restaurant already exists' }, { status: 409 });
    }

    const body = await request.json();

    // Create restaurant
    const restaurant = await prisma.restaurant.create({
      data: {
        name: body.name || 'My Restaurant',
        slug: `restaurant-${session.user.id}`,
        description: body.description || '',
        ownerId: session.user.id,
        // Default location data (required by schema)
        address: '123 Main St',
        city: 'New York',
        state: 'NY',
        zipCode: '10001',
        country: 'USA',
        latitude: 40.7128,
        longitude: -74.0060,
        isRescueActive: false,
        rating: 0,
        reviewCount: 0,
      },
    });

    return NextResponse.json({ restaurant }, { status: 201 });

  } catch (error) {
    console.error('Create restaurant error:', error);
    return NextResponse.json({ error: 'Failed to create restaurant' }, { status: 500 });
  }
}
