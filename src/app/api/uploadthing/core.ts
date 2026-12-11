// UploadThing Core Configuration
// Define file routes and permissions for uploads

import { createUploadthing, type FileRouter } from 'uploadthing/next';
import { UploadThingError } from 'uploadthing/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { recordPortalActivity } from '@/lib/portal-activity-log';

async function logPartnerMediaUpload(
  userId: string,
  role: string,
  mediaKind: string,
  fileName: string,
  url: string
) {
  if (role !== 'RESTAURANT_OWNER') return;
  try {
    const owned = await prisma.restaurant.findMany({
      where: { ownerId: userId },
      select: { id: true, city: true },
      take: 1,
    });
    const primary = owned[0];
    await recordPortalActivity({
      actorId: userId,
      actorRole: 'RESTAURANT_OWNER',
      action: 'PARTNER_MEDIA_UPLOADED',
      summary: `Uploaded ${mediaKind} image ("${fileName}")`,
      restaurantId: primary?.id ?? null,
      city: primary?.city ?? null,
      metadata: { mediaKind, fileName, url },
    });
  } catch {
    // Non-blocking
  }
}

const f = createUploadthing();

// File router for handling uploads
export const ourFileRouter = {
  // Menu item images - Restaurant owners & admins
  menuItemImage: f({ image: { maxFileSize: '4MB', maxFileCount: 1 } })
    .middleware(async () => {
      const session = await auth();

      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }

      if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
        throw new UploadThingError('Only restaurant owners can upload menu images');
      }

      return { userId: session.user.id, role: session.user.role };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const url = file.ufsUrl || file.url;
      await logPartnerMediaUpload(metadata.userId, metadata.role, 'menu item', file.name, url);
      return { url };
    }),

  // Profile picture - Any authenticated user
  profilePicture: f({ image: { maxFileSize: '4MB', maxFileCount: 1 } })
    .middleware(async () => {
      const session = await auth();

      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }

      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ file }) => {
      return { url: file.ufsUrl || file.url };
    }),

  // Restaurant banner & logo - Restaurant owners & admins
  restaurantBanner: f({ image: { maxFileSize: '4MB', maxFileCount: 1 } })
    .middleware(async () => {
      const session = await auth();

      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }

      if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
        throw new UploadThingError('Only restaurant owners can upload banners');
      }

      return { userId: session.user.id, role: session.user.role };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const url = file.ufsUrl || file.url;
      await logPartnerMediaUpload(
        metadata.userId,
        metadata.role,
        'restaurant banner/logo',
        file.name,
        url
      );
      return { url };
    }),

  // Customer review photos - Any authenticated user (up to 4 images)
  reviewImage: f({ image: { maxFileSize: '4MB', maxFileCount: 4 } })
    .middleware(async () => {
      const session = await auth();
      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }
      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ file }) => {
      return { url: file.ufsUrl || file.url };
    }),

  // Courier onboarding verification documents (license / ID / vehicle photo)
  courierDocument: f({ image: { maxFileSize: '4MB', maxFileCount: 1 } })
    .middleware(async () => {
      const session = await auth();
      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }
      return { userId: session.user.id, role: session.user.role };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const url = file.ufsUrl || file.url;
      try {
        await recordPortalActivity({
          actorId: metadata.userId,
          actorRole: 'COURIER',
          action: 'COURIER_DOCUMENT_UPLOADED',
          summary: `Uploaded courier verification document ("${file.name}")`,
          metadata: { fileName: file.name, url },
        });
      } catch {
        // Non-blocking
      }
      return { url };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
