import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { User } from '@/models/User';
import { ConsentUpdateSchema } from '@/lib/validators/auth';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET() {
  const { auth, error } = await requireAuth();
  if (error) return error;

  await connectDB();
  const user = await User.findById(auth.userId);
  if (!user) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  return NextResponse.json({
    email: user.email,
    fullName: user.fullName,
    phone: user.phone || '',
    role: user.role,
    preferredLocale: user.preferredLocale,
    preferredCalendar: user.preferredCalendar,
    notificationChannels: user.notificationChannels,
    consent: user.consent,
  });
}

export async function PATCH(request: Request) {
  const { auth, error } = await requireAuth();
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = ConsentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const user = await User.findById(auth.userId);
  if (!user) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  user.consent = {
    accepted: parsed.data.accepted,
    acceptedAt: parsed.data.accepted ? new Date() : user.consent.acceptedAt,
    version: '2026-01',
  };
  if (parsed.data.preferredLocale) user.preferredLocale = parsed.data.preferredLocale;
  if (parsed.data.preferredCalendar) user.preferredCalendar = parsed.data.preferredCalendar;
  if (parsed.data.notificationChannels) user.notificationChannels = parsed.data.notificationChannels;

  await user.save();

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'account.consent.update',
    targetType: 'User',
    targetId: auth.userId,
    ip: extractClientIp(request),
    metadata: {
      accepted: parsed.data.accepted,
      preferredCalendar: user.preferredCalendar,
      channelsCount: user.notificationChannels.length,
    },
  });

  return NextResponse.json({
    consent: user.consent,
    preferredLocale: user.preferredLocale,
    preferredCalendar: user.preferredCalendar,
    notificationChannels: user.notificationChannels,
  });
}
