import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/db';
import { User } from '@/models/User';
import { FamilyMember } from '@/models/FamilyMember';
import { RegisterSchema } from '@/lib/validators/auth';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';
import { recordAudit } from '@/lib/audit';
import { logger } from '@/lib/logger';

export async function POST(request: Request) {
  const ip = extractClientIp(request);
  const rl = checkRateLimit(`register:${ip}`, { windowMs: 15 * 60_000, maxRequests: 10 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many registration requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const normalizedEmail = data.email.toLowerCase();

  await connectDB();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    return NextResponse.json(
      { error: 'An account with this email already exists.' },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(data.password, 12);

  const user = await User.create({
    email: normalizedEmail,
    passwordHash,
    fullName: data.fullName,
    phone: data.phone || undefined,
    role: data.role,
    preferredLocale: data.preferredLocale,
    preferredCalendar: data.preferredCalendar,
    notificationChannels: ['email'],
    consent: {
      accepted: true,
      acceptedAt: new Date(),
      version: '2026-01',
    },
  });

  // Automatically create a "Self" family profile for patient accounts
  if (user.role === 'patient') {
    await FamilyMember.create({
      userId: user._id,
      name: user.fullName,
      relation: 'self',
    });
  }

  await recordAudit({
    actorUserId: user._id.toString(),
    actorRole: user.role,
    action: 'auth.register',
    targetType: 'User',
    targetId: user._id.toString(),
    ip,
    metadata: { role: user.role, consentAccepted: true },
  });

  logger.info('auth.register.success', { userId: user._id.toString(), role: user.role });

  return NextResponse.json(
    {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    },
    { status: 201 }
  );
}
