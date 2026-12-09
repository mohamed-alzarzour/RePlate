// Firebase Configuration and Initialization
// This file sets up Firebase for push notifications using FCM

// =============================================================================
// CLIENT-SIDE ONLY - Do not import in Server Components
// =============================================================================

import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, Messaging } from 'firebase/messaging';

// Firebase configuration - These should be in your .env.local file
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// VAPID key for web push (generate from Firebase Console)
const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

// =============================================================================
// INITIALIZATION
// =============================================================================

let firebaseApp: FirebaseApp | null = null;
let messaging: Messaging | null = null;

/**
 * Initialize Firebase App (singleton pattern)
 */
export function initializeFirebase(): FirebaseApp | null {
  if (typeof window === 'undefined') {
    // Server-side - return null
    return null;
  }

  if (getApps().length === 0) {
    if (!firebaseConfig.apiKey) {
      console.warn('[Firebase] Missing configuration. Push notifications disabled.');
      return null;
    }
    firebaseApp = initializeApp(firebaseConfig);
  } else {
    firebaseApp = getApps()[0];
  }

  return firebaseApp;
}

/**
 * Get Firebase Messaging instance
 */
export function getFirebaseMessaging(): Messaging | null {
  if (typeof window === 'undefined') {
    return null;
  }

  if (!messaging) {
    const app = initializeFirebase();
    if (app) {
      try {
        messaging = getMessaging(app);
      } catch (error) {
        console.error('[Firebase] Failed to initialize messaging:', error);
        return null;
      }
    }
  }

  return messaging;
}

// =============================================================================
// TOKEN MANAGEMENT
// =============================================================================

/**
 * Request notification permission and get FCM token
 * @returns The FCM token if permission granted, null otherwise
 */
export async function requestNotificationPermission(): Promise<string | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  // Check if notifications are supported
  if (!('Notification' in window)) {
    console.warn('[Firebase] Notifications not supported in this browser');
    return null;
  }

  // Request permission
  const permission = await Notification.requestPermission();
  
  if (permission !== 'granted') {
    console.log('[Firebase] Notification permission denied');
    return null;
  }

  // Get the FCM token
  const messagingInstance = getFirebaseMessaging();
  if (!messagingInstance) {
    return null;
  }

  try {
    // Register service worker
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    
    // Get token with VAPID key
    const token = await getToken(messagingInstance, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });

    if (token) {
      console.log('[Firebase] FCM Token obtained:', token.substring(0, 20) + '...');
      return token;
    } else {
      console.warn('[Firebase] No FCM token available');
      return null;
    }
  } catch (error) {
    console.error('[Firebase] Error getting FCM token:', error);
    return null;
  }
}

// =============================================================================
// MESSAGE HANDLING
// =============================================================================

export interface ForegroundMessagePayload {
  notification?: {
    title?: string;
    body?: string;
  };
  data?: Record<string, string>;
}

/**
 * Listen for foreground messages
 * @param callback Function to call when a message is received
 */
export function onForegroundMessage(
  callback: (payload: ForegroundMessagePayload) => void
): () => void {
  const messagingInstance = getFirebaseMessaging();
  
  if (!messagingInstance) {
    return () => {}; // Return empty cleanup function
  }

  const unsubscribe = onMessage(messagingInstance, (payload) => {
    console.log('[Firebase] Foreground message received:', payload);
    callback(payload);
  });

  return unsubscribe;
}

// =============================================================================
// NOTIFICATION DISPLAY (Foreground)
// =============================================================================

/**
 * Show a browser notification (for foreground messages)
 */
export function showNotification(title: string, options?: NotificationOptions): void {
  if (typeof window === 'undefined') return;
  
  if (Notification.permission === 'granted') {
    new Notification(title, {
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      ...options,
    });
  }
}
