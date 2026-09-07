// Custom hook for simulating courier movement
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { OrderTrackingStatus } from '../components/features/tracking/OrderStatusTimeline';

interface Coordinates {
  lat: number;
  lng: number;
}

interface UseCourierSimulationOptions {
  startLocation: Coordinates;  // Restaurant
  endLocation: Coordinates;    // User
  durationMs?: number;         // Total duration (default 30s)
  updateIntervalMs?: number;   // How often to update (default 500ms)
  autoStart?: boolean;
}

interface CourierSimulationState {
  courierLocation: Coordinates;
  progress: number;  // 0-1
  status: OrderTrackingStatus;
  isRunning: boolean;
  estimatedTimeRemaining: string;
}

// Status thresholds based on progress
const STATUS_THRESHOLDS: { threshold: number; status: OrderTrackingStatus }[] = [
  { threshold: 0, status: 'preparing' },
  { threshold: 0.05, status: 'picked_up' },
  { threshold: 0.15, status: 'on_the_way' },
  { threshold: 0.85, status: 'arriving' },
  { threshold: 1, status: 'delivered' },
];

function getStatusFromProgress(progress: number): OrderTrackingStatus {
  // Find the highest threshold that progress has passed
  for (let i = STATUS_THRESHOLDS.length - 1; i >= 0; i--) {
    if (progress >= STATUS_THRESHOLDS[i].threshold) {
      return STATUS_THRESHOLDS[i].status;
    }
  }
  return 'preparing';
}

function interpolateCoordinates(
  start: Coordinates,
  end: Coordinates,
  progress: number
): Coordinates {
  // Add some natural movement variation (slight curve)
  const easeProgress = easeInOutCubic(progress);
  
  // Add slight random wobble to simulate real movement
  const wobble = Math.sin(progress * Math.PI * 8) * 0.0001;
  
  return {
    lat: start.lat + (end.lat - start.lat) * easeProgress + wobble,
    lng: start.lng + (end.lng - start.lng) * easeProgress + wobble,
  };
}

// Easing function for natural movement
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function formatTimeRemaining(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  
  if (minutes > 0) {
    return `${minutes} min`;
  }
  return `${seconds} sec`;
}

export function useCourierSimulation({
  startLocation,
  endLocation,
  durationMs = 30000,  // 30 seconds default
  updateIntervalMs = 500,
  autoStart = false,
}: UseCourierSimulationOptions) {
  const [state, setState] = useState<CourierSimulationState>({
    courierLocation: startLocation,
    progress: 0,
    status: 'preparing',
    isRunning: false,
    estimatedTimeRemaining: formatTimeRemaining(durationMs),
  });

  const startTimeRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const updatePosition = useCallback(() => {
    if (!startTimeRef.current) return;

    const elapsed = Date.now() - startTimeRef.current;
    const progress = Math.min(1, elapsed / durationMs);
    const timeRemaining = Math.max(0, durationMs - elapsed);
    
    const newLocation = interpolateCoordinates(startLocation, endLocation, progress);
    const newStatus = getStatusFromProgress(progress);

    setState({
      courierLocation: newLocation,
      progress,
      status: newStatus,
      isRunning: progress < 1,
      estimatedTimeRemaining: formatTimeRemaining(timeRemaining),
    });

    if (progress >= 1) {
      stop();
    }
  }, [startLocation, endLocation, durationMs]);

  const start = useCallback(() => {
    if (state.isRunning) return;

    startTimeRef.current = Date.now();
    setState(prev => ({ ...prev, isRunning: true }));

    // Use interval for consistent updates
    intervalRef.current = setInterval(updatePosition, updateIntervalMs);
    updatePosition();
  }, [state.isRunning, updatePosition, updateIntervalMs]);

  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setState(prev => ({ ...prev, isRunning: false }));
  }, []);

  const reset = useCallback(() => {
    stop();
    startTimeRef.current = null;
    setState({
      courierLocation: startLocation,
      progress: 0,
      status: 'preparing',
      isRunning: false,
      estimatedTimeRemaining: formatTimeRemaining(durationMs),
    });
  }, [startLocation, durationMs, stop]);

  // Auto-start if enabled
  useEffect(() => {
    if (autoStart) {
      start();
    }
    return () => stop();
  }, [autoStart, start, stop]);

  return {
    ...state,
    start,
    stop,
    reset,
  };
}
