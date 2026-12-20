import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { FamilyMember } from '@/models/FamilyMember';
import { FamilyMemberCreateSchema } from '@/lib/validators/patient';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function GET() {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  await connectDB();
  const members = await FamilyMember.find({ userId: auth.userId }).sort({ createdAt: 1 });
  return NextResponse.json({ members: members.map((m) => m.toSafeDTO()) });
}

export async function POST(request: Request) {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = FamilyMemberCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const member = await FamilyMember.create({
    userId: auth.userId,
    name: parsed.data.name,
    relation: parsed.data.relation,
    dateOfBirthEncrypted: parsed.data.dateOfBirth,
    notesEncrypted: parsed.data.notes,
  });

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'patient.family.create',
    targetType: 'FamilyMember',
    targetId: member._id.toString(),
    ip: extractClientIp(request),
    metadata: { relation: member.relation },
  });

  return NextResponse.json({ member: member.toSafeDTO() }, { status: 201 });
}
