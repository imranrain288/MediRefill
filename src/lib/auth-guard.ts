import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from './auth';
import { connectDB } from './db';
import { User, type UserRole } from '@/models/User';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  pharmacyId?: string;
}

/**
 * Enforces authentication and role-based access control (RBAC) in API Route Handlers.
 *
 * CRITICAL PRIVACY BOUNDARY:
 * Patient routes MUST pass `['patient', 'admin']` (never pharmacy roles) so pharmacies
 * can never access any patient's personal medicine list.
 */
export async function requireAuth(
  allowedRoles?: UserRole[]
): Promise<{ auth: AuthenticatedContext; error?: never } | { auth?: never; error: NextResponse }> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return {
      error: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }

  // Verify the account still exists and is active (JWT sessions can outlive deletion/deactivation).
  await connectDB();
  const dbUser = await User.findById(session.user.id).select('isActive role pharmacyId email fullName');
  if (!dbUser || !dbUser.isActive) {
    return {
      error: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }

  const role = dbUser.role;
  if (allowedRoles && !allowedRoles.includes(role)) {
    return {
      error: NextResponse.json({ error: 'Forbidden for your account role.' }, { status: 403 }),
    };
  }

  return {
    auth: {
      userId: dbUser._id.toString(),
      email: dbUser.email,
      name: dbUser.fullName,
      role,
      pharmacyId: dbUser.pharmacyId?.toString(),
    },
  };
}

/**
 * Verifies bearer token on Vercel Cron or external scheduler endpoints.
 */
export function verifyCronAuth(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return process.env.NODE_ENV !== 'production';
  }
  const authHeader = request.headers.get('authorization');
  return authHeader === `Bearer ${secret}`;
}
