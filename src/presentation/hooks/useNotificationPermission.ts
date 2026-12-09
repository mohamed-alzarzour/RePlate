// useNotificationPermission Hook
// Manages browser notification permissions and FCM token registration

'use client';

import { useState, useEffect, useCallback } from 'react';
import { requestNotificationPermission, onForegroundMessage, showNotification } from '@/lib/firebase';

type PermissionStatus = 'default' | 'granted' | 'denied' | 'unsupported';

interface UseNotificationPermissionReturn {
  permission: PermissionStatus;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  requestPermission: () => Promise<void>;
  isSupported: boolean;
}

export function useNotificationPermission(): UseNotificationPermissionReturn {
  const [permission, setPermission] = useState<PermissionStatus>('default');
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSupported, setIsSupported] = useState(false);

  // Check initial permission state asynchronously to avoid cascading renders & hydration mismatches
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const timer = window.setTimeout(() => {
      if (!('Notification' in window)) {
        setIsSupported(false);
        setPermission('unsupported');
        return;
      }
      setIsSupported(true);
      setPermission(Notification.permission as PermissionStatus);
    }, 0);

    if (!('Notification' in window)) {
      return () => window.clearTimeout(timer);
    }

    // Set up foreground message listener
    const unsubscribe = onForegroundMessage((payload) => {
      const { title, body } = payload.notification || {};
      if (title) {
        showNotification(title, {
          body,
          tag: payload.data?.orderId || 'notification',
          data: payload.data,
        });
      }
    });

    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  // Request permission and save token
  const requestPermission = useCallback(async () => {
    if (!isSupported) {
      setError('Notifications are not supported in this browser');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const fcmToken = await requestNotificationPermission();

      if (fcmToken) {
        setToken(fcmToken);
        setPermission('granted');

        // Save token to user profile via API
        await saveFcmToken(fcmToken);
      } else {
        setPermission(Notification.permission as PermissionStatus);
        if (Notification.permission === 'denied') {
          setError('Notification permission was denied. Please enable it in browser settings.');
        }
      }
    } catch (err) {
      console.error('[Notification] Error requesting permission:', err);
      setError(err instanceof Error ? err.message : 'Failed to enable notifications');
    } finally {
      setIsLoading(false);
    }
  }, [isSupported]);

  return {
    permission,
    token,
    isLoading,
    error,
    requestPermission,
    isSupported,
  };
}

// =============================================================================
// Server Action to save FCM token
// =============================================================================

async function saveFcmToken(token: string): Promise<void> {
  try {
    const response = await fetch('/api/user/fcm-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fcmToken: token }),
    });

    if (!response.ok) {
      throw new Error('Failed to save FCM token');
    }

    console.log('[Notification] FCM token saved to profile');
  } catch (error) {
    console.error('[Notification] Error saving FCM token:', error);
    throw error;
  }
}
