// UploadThing Core Configuration
// Define file routes and permissions for uploads

import { createUploadthing, type FileRouter } from 'uploadthing/next';
import { UploadThingError } from 'uploadthing/server';
import { auth } from '@/lib/auth';

const f = createUploadthing();

// File router for handling uploads
export const ourFileRouter = {
  // Menu item images - Restaurant owners only
  menuItemImage: f({ image: { maxFileSize: '4MB', maxFileCount: 1 } })
    .middleware(async () => {
      const session = await auth();
      
      // Check if user is logged in
      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }
      
      // Check if user is a restaurant owner
      if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
        throw new UploadThingError('Only restaurant owners can upload menu images');
      }
      
      // Return metadata to be stored with the file
      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log('[UploadThing] Menu image uploaded by:', metadata.userId);
      console.log('[UploadThing] File URL:', file.url);
      
      // Return the file URL to the client
      return { url: file.url };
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
    .onUploadComplete(async ({ metadata, file }) => {
      console.log('[UploadThing] Profile picture uploaded by:', metadata.userId);
      console.log('[UploadThing] File URL:', file.url);
      
      return { url: file.url };
    }),

  // Restaurant banner - Restaurant owners only
  restaurantBanner: f({ image: { maxFileSize: '4MB', maxFileCount: 1 } })
    .middleware(async () => {
      const session = await auth();

      if (!session?.user?.id) {
        throw new UploadThingError('Unauthorized');
      }

      if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
        throw new UploadThingError('Only restaurant owners can upload banners');
      }

      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ file }) => {
      return { url: file.ufsUrl || file.url };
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

} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
