// Presentation Hook: useAuth
'use client';

import { useCallback } from 'react';
import { useAuthStore } from '../stores/authStore';

export function useAuth() {
  const { user, token, isAuthenticated, isLoading, setUser, logout, setLoading } = useAuthStore();

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Login failed');
      }

      const data = await response.json();
      setUser(data.user, data.token);
      return data;
    } catch (error) {
      setLoading(false);
      throw error;
    }
  }, [setUser, setLoading]);

  const register = useCallback(async (
    email: string, 
    password: string, 
    name: string
  ) => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Registration failed');
      }

      const data = await response.json();
      setUser(data.user, data.token);
      return data;
    } catch (error) {
      setLoading(false);
      throw error;
    }
  }, [setUser, setLoading]);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      logout();
    }
  }, [logout]);

  return {
    user,
    token,
    isAuthenticated,
    isLoading,
    login,
    register,
    logout: signOut,
  };
}
