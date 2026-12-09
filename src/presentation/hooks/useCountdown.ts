// Custom hooks for countdown timers (React 19 Compiler & SSR-hydration safe)
'use client';

import { useState, useEffect, useMemo } from 'react';

export interface CountdownTime {
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  isExpired: boolean;
  formatted: string;
  formattedShort: string;
}

function computeCountdown(endTimeMs: number, nowMs: number): CountdownTime {
  const totalMs = Math.max(0, endTimeMs - nowMs);
  const hours = Math.floor(totalMs / (1000 * 60 * 60));
  const minutes = Math.floor((totalMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((totalMs % (1000 * 60)) / 1000);
  const isExpired = totalMs <= 0;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0) parts.push(`${minutes}m`);
  if (hours === 0) parts.push(`${seconds}s`);
  const formatted = parts.join(' ') || '0s';

  const formattedShort = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${seconds}s`;

  return {
    hours,
    minutes,
    seconds,
    totalMs,
    isExpired,
    formatted,
    formattedShort,
  };
}

export function useCountdown(endTime: string | Date): CountdownTime {
  const endTimeMs = useMemo(() => {
    const d = typeof endTime === 'string' ? new Date(endTime) : endTime;
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
  }, [endTime]);

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const init = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, []);

  return useMemo(() => {
    if (nowMs === null) {
      return {
        hours: 0,
        minutes: 0,
        seconds: 0,
        totalMs: 0,
        isExpired: false,
        formatted: '--:--',
        formattedShort: '--:--',
      };
    }
    return computeCountdown(endTimeMs, nowMs);
  }, [endTimeMs, nowMs]);
}

// Hook for multiple countdowns driven by a single shared 1-second timer
export function useMultipleCountdowns(
  endTimes: Record<string, string | Date>
): Record<string, CountdownTime> {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const init = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, []);

  return useMemo(() => {
    if (nowMs === null) return {};
    const result: Record<string, CountdownTime> = {};
    for (const [id, rawEnd] of Object.entries(endTimes)) {
      const end = typeof rawEnd === 'string' ? new Date(rawEnd) : rawEnd;
      const endMs = end instanceof Date && !Number.isNaN(end.getTime()) ? end.getTime() : 0;
      result[id] = computeCountdown(endMs, nowMs);
    }
    return result;
  }, [endTimes, nowMs]);
}
