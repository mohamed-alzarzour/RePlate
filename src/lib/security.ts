import crypto from 'node:crypto';
import { z } from 'zod';

/**
 * Deterministically hash a high-entropy token with SHA-256 before storing or querying in DB.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Generate a cryptographically secure random hex token (32 bytes = 64 hex chars).
 */
export function generateSecureToken(bytes: number = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Unified strong password validation schema shared across registration,
 * password reset, password change, and admin creation.
 */
export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

/**
 * Normalize an email address for consistent DB lookups and uniqueness.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Never expose raw Prisma, SQL, or stack error messages to API callers.
 */
export function sanitizeErrorMessage(_error: unknown, fallback: string): string {
  return fallback;
}
