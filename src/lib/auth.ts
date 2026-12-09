// NextAuth.js v5 Configuration (Node.js runtime — includes Prisma & bcrypt)
import 'server-only';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '@/infrastructure/database/prisma/client';
import { authConfig, type ExtendedUser, type UserRole } from './auth.config';

export type { ExtendedUser, UserRole };

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

async function getUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      passwordHash: true,
      avatar: true,
      isActive: true,
      tokenVersion: true,
    },
  });
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        try {
          const validated = loginSchema.safeParse(credentials);
          if (!validated.success) {
            return null;
          }

          const { email, password } = validated.data;
          const user = await getUserByEmail(email);
          if (!user || !user.isActive) {
            return null;
          }

          const isValid = await bcrypt.compare(password, user.passwordHash);
          if (!isValid) {
            return null;
          }

          // Track last login time asynchronously without blocking sign-in
          prisma.user
            .update({
              where: { id: user.id },
              data: { lastLoginAt: new Date() },
            })
            .catch(() => undefined);

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role as UserRole,
            image: user.avatar,
            tokenVersion: user.tokenVersion,
          };
        } catch (error) {
          console.error('[Auth] Credentials authorize failed:', error instanceof Error ? error.message : 'Unknown error');
          return null;
        }
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);

      // On subsequent requests (not initial sign-in), verify user is still active and tokenVersion matches
      if (!params.user && typeof token.id === 'string' && token.id.length > 0) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: { isActive: true, tokenVersion: true, role: true },
          });

          if (
            !dbUser ||
            !dbUser.isActive ||
            (typeof token.tokenVersion === 'number' && dbUser.tokenVersion !== token.tokenVersion)
          ) {
            return null;
          }

          token.role = dbUser.role;
        } catch {
          // If DB is transiently unavailable, preserve existing verified JWT
        }
      }

      return token;
    },
  },
});

declare module 'next-auth' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface User extends ExtendedUser {}
  interface Session {
    user: ExtendedUser;
  }
}
