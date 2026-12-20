import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { connectDB } from './db';
import { User, type UserRole } from '@/models/User';
import { logger } from './logger';
import { hashIdentifier } from './crypto';
import { checkRateLimit } from './rate-limit';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: UserRole;
      pharmacyId?: string;
      preferredLocale: 'en' | 'ne';
      preferredCalendar: 'AD' | 'BS';
    };
  }

  interface User {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    pharmacyId?: string;
    preferredLocale: 'en' | 'ne';
    preferredCalendar: 'AD' | 'BS';
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    role: UserRole;
    pharmacyId?: string;
    preferredLocale: 'en' | 'ne';
    preferredCalendar: 'AD' | 'BS';
  }
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: '/en/auth/login',
  },
  providers: [
    CredentialsProvider({
      name: 'Email and Password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        // Per-account rate limit to prevent credential stuffing
        const emailKey = `login:${hashIdentifier(email)}`;
        const rl = checkRateLimit(emailKey, { windowMs: 15 * 60_000, maxRequests: 10 });
        if (!rl.allowed) {
          logger.warn('auth.login.rate_limited', { emailHash: hashIdentifier(email) });
          throw new Error('Too many login attempts. Please wait a few minutes and try again.');
        }

        await connectDB();
        const user = await User.findOne({ email, isActive: true }).select('+passwordHash');
        if (!user) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
          logger.warn('auth.login.failed', { userId: user._id.toString() });
          return null;
        }

        logger.info('auth.login.success', { userId: user._id.toString(), role: user.role });

        return {
          id: user._id.toString(),
          email: user.email,
          name: user.fullName,
          role: user.role,
          pharmacyId: user.pharmacyId?.toString(),
          preferredLocale: user.preferredLocale,
          preferredCalendar: user.preferredCalendar,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.pharmacyId = user.pharmacyId;
        token.preferredLocale = user.preferredLocale;
        token.preferredCalendar = user.preferredCalendar;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: token.id,
        email: session.user?.email || '',
        name: session.user?.name || '',
        role: token.role,
        pharmacyId: token.pharmacyId,
        preferredLocale: token.preferredLocale || 'en',
        preferredCalendar: token.preferredCalendar || 'AD',
      };
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
