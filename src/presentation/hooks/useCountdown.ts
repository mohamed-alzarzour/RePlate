// Custom hook for countdown timer
'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';

interface CountdownTime {
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  isExpired: boolean;
  formatted: string;
  formattedShort: string;
}

export function useCountdown(endTime: string | Date): CountdownTime {
  // Convert endTime to a stable string for dependency tracking
  const endTimeString = typeof endTime === 'string' ? endTime : endTime?.toISOString();
  
  // Stabilize the endTime value to prevent infinite loops
  const endTimeMs = useMemo(() => {
    const end = typeof endTime === 'string' ? new Date(endTime) : endTime;
    return end.getTime();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endTimeString]);
  
  const endTimeRef = useRef(endTimeMs);
  endTimeRef.current = endTimeMs;
  
  const calculateTimeLeft = useCallback((): CountdownTime => {
    const now = new Date();
    const totalMs = Math.max(0, endTimeRef.current - now.getTime());
    
    const hours = Math.floor(totalMs / (1000 * 60 * 60));
    const minutes = Math.floor((totalMs % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((totalMs % (1000 * 60)) / 1000);
    const isExpired = totalMs <= 0;
    
    // Format: "1h 20m 30s"
    const parts: string[] = [];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0 || hours > 0) parts.push(`${minutes}m`);
    if (hours === 0) parts.push(`${seconds}s`);
    const formatted = parts.join(' ') || '0s';
    
    // Short format: "1h 20m" or "20m 30s"
    const formattedShort = hours > 0 
      ? `${hours}h ${minutes}m`
      : `${minutes}m ${seconds}s`;
    
    return {
      hours,
      minutes,
      seconds,
      totalMs,
      isExpired,
      formatted,
      formattedShort,
    };
  }, []); // No dependencies - uses ref
  
  const [timeLeft, setTimeLeft] = useState<CountdownTime>(() => calculateTimeLeft());
  
  useEffect(() => {
    // Update every second
    const interval = setInterval(() => {
      const newTime = calculateTimeLeft();
      setTimeLeft(newTime);
      
      // Clear interval when expired
      if (newTime.isExpired) {
        clearInterval(interval);
      }
    }, 1000);
    
    return () => clearInterval(interval);
  }, [calculateTimeLeft]);
  
  // Update when endTime changes
  useEffect(() => {
    setTimeLeft(calculateTimeLeft());
  }, [endTimeMs, calculateTimeLeft]);
  
  return timeLeft;
}

// Hook for multiple countdowns (more efficient)
export function useMultipleCountdowns(
  endTimes: Record<string, string | Date>
): Record<string, CountdownTime> {
  const [times, setTimes] = useState<Record<string, CountdownTime>>({});
  
  useEffect(() => {
    const calculateAll = () => {
      const now = new Date();
      const newTimes: Record<string, CountdownTime> = {};
      
      for (const [id, endTime] of Object.entries(endTimes)) {
        const end = typeof endTime === 'string' ? new Date(endTime) : endTime;
        const totalMs = Math.max(0, end.getTime() - now.getTime());
        
        const hours = Math.floor(totalMs / (1000 * 60 * 60));
        const minutes = Math.floor((totalMs % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((totalMs % (1000 * 60)) / 1000);
        const isExpired = totalMs <= 0;
        
        const parts: string[] = [];
        if (hours > 0) parts.push(`${hours}h`);
        if (minutes > 0 || hours > 0) parts.push(`${minutes}m`);
        if (hours === 0) parts.push(`${seconds}s`);
        
        newTimes[id] = {
          hours,
          minutes,
          seconds,
          totalMs,
          isExpired,
          formatted: parts.join(' ') || '0s',
          formattedShort: hours > 0 
            ? `${hours}h ${minutes}m`
            : `${minutes}m ${seconds}s`,
        };
      }
      
      return newTimes;
    };
    
    setTimes(calculateAll());
    
    const interval = setInterval(() => {
      setTimes(calculateAll());
    }, 1000);
    
    return () => clearInterval(interval);
  }, [endTimes]);
  
  return times;
}
