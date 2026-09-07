// Firebase Messaging Service Worker
// This handles push notifications when the app is closed or in background

// =============================================================================
// IMPORTANT: Replace these values with your Firebase project configuration
// You can find these in Firebase Console > Project Settings > General
// =============================================================================

// Import Firebase scripts (use importScripts in service worker context)
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-messaging-compat.js');

// Firebase configuration - Replace with your actual config
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Get Firebase Messaging instance
const messaging = firebase.messaging();

// =============================================================================
// BACKGROUND MESSAGE HANDLER
// This is triggered when a push notification arrives while the app is closed
// =============================================================================

messaging.onBackgroundMessage((payload) => {
  console.log('[SW] Background message received:', payload);

  // Extract notification data
  const notificationTitle = payload.notification?.title || 'RePlate';
  const notificationOptions = {
    body: payload.notification?.body || 'You have a new notification',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: payload.data?.orderId || 'notification',
    data: payload.data,
    
    // Action buttons (optional)
    actions: [
      {
        action: 'view',
        title: 'View',
      },
      {
        action: 'dismiss',
        title: 'Dismiss',
      }
    ],
    
    // Vibration pattern for mobile
    vibrate: [200, 100, 200],
    
    // Keep notification visible
    requireInteraction: true,
  };

  // Show the notification
  self.registration.showNotification(notificationTitle, notificationOptions);
});

// =============================================================================
// NOTIFICATION CLICK HANDLER
// Handle what happens when user clicks the notification
// =============================================================================

self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked:', event);

  // Close the notification
  event.notification.close();

  // Get the action and data
  const action = event.action;
  const data = event.notification.data || {};

  // Handle different actions
  if (action === 'dismiss') {
    return; // Just close the notification
  }

  // Determine URL to open based on notification type
  let urlToOpen = '/';
  
  if (data.type === 'order_update' && data.orderId) {
    urlToOpen = `/tracking/${data.orderId}`;
  } else if (data.type === 'rescue_deal') {
    urlToOpen = '/rescue';
  } else if (data.type === 'promotion') {
    urlToOpen = '/search';
  }

  // Open or focus the app
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Check if app is already open
        for (const client of clientList) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            client.navigate(urlToOpen);
            return client.focus();
          }
        }
        
        // Open new window if app is not open
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

// =============================================================================
// SERVICE WORKER LIFECYCLE
// =============================================================================

self.addEventListener('install', (event) => {
  console.log('[SW] Service Worker installed');
  self.skipWaiting(); // Activate immediately
});

self.addEventListener('activate', (event) => {
  console.log('[SW] Service Worker activated');
  event.waitUntil(clients.claim()); // Take control of all clients
});
