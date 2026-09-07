// UploadThing Route Handler
import { createRouteHandler } from 'uploadthing/next';
import { ourFileRouter } from './core';
import { NextResponse } from 'next/server';

// Check for UploadThing token
const hasUploadThingToken = !!process.env.UPLOADTHING_TOKEN;

if (!hasUploadThingToken) {
  console.warn('[UploadThing] ⚠️  UPLOADTHING_TOKEN not configured. File uploads will not work.');
  console.warn('[UploadThing] See docs/UPLOADTHING_SETUP.md for setup instructions.');
}

// If token is missing, return a helpful error instead of crashing
const fallbackHandler = async () => {
  return NextResponse.json(
    { 
      error: 'File uploads are not configured. Please add UPLOADTHING_TOKEN to your .env file.',
      setupGuide: '/docs/UPLOADTHING_SETUP.md'
    },
    { status: 503 }
  );
};

// Export routes for Next.js App Router
const handlers = hasUploadThingToken
  ? createRouteHandler({
      router: ourFileRouter,
      config: {},
    })
  : { GET: fallbackHandler, POST: fallbackHandler };

export const { GET, POST } = handlers;
