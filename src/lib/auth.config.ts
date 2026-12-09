import type { NextAuthConfig } from 'next-auth';
import type { AppRole } from './route-access';

export type UserRole = AppRole;

export interface ExtendedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  image?: string | null;
  tokenVersion?: number;
}

/**
 * Edge-safe NextAuth v5 configuration (no Prisma, pg, or bcryptjs imports).
 * Shared between middleware/proxy (Edge Runtime) and full Node auth.ts.
 */
export const authConfig = {
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        const extUser = user as ExtendedUser;
        token.id = extUser.id;
        token.role = extUser.role;
        token.tokenVersion = extUser.tokenVersion ?? 0;
        if (extUser.image !== undefined) {
          token.picture = extUser.image;
        }
      }
      if (trigger === 'update' && session) {
        const updatePayload =
          typeof session === 'object' && 'user' in session && session.user && typeof session.user === 'object'
            ? (session.user as { name?: unknown; email?: unknown; image?: unknown })
            : (session as { name?: unknown; email?: unknown; image?: unknown });
        if (typeof updatePayload.name === 'string') token.name = updatePayload.name;
        if (typeof updatePayload.email === 'string') token.email = updatePayload.email;
        if (typeof updatePayload.image === 'string' || updatePayload.image === null) {
          token.picture = updatePayload.image;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? '';
        session.user.role = (token.role as UserRole) ?? 'CUSTOMER';
        if (token.picture !== undefined) {
          session.user.image = token.picture as string | null;
        }
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
