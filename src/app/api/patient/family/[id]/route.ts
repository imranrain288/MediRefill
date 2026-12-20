import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { FamilyMember } from '@/models/FamilyMember';
import { PatientMedicine } from '@/models/PatientMedicine';
import { FamilyMemberCreateSchema } from '@/lib/validators/patient';
import { recordAudit } from '@/lib/audit';
import { extractClientIp } from '@/lib/rate-limit';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = FamilyMemberCreateSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  await connectDB();
  const member = await FamilyMember.findOne({ _id: id, userId: auth.userId });
  if (!member) {
    return NextResponse.json({ error: 'Family profile not found.' }, { status: 404 });
  }

  if (parsed.data.name !== undefined) member.name = parsed.data.name;
  if (parsed.data.relation !== undefined) member.relation = parsed.data.relation;
  if (parsed.data.dateOfBirth !== undefined) member.dateOfBirthEncrypted = parsed.data.dateOfBirth;
  if (parsed.data.notes !== undefined) member.notesEncrypted = parsed.data.notes;

  await member.save();
  return NextResponse.json({ member: member.toSafeDTO() });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { auth, error } = await requireAuth(['patient', 'admin']);
  if (error) return error;

  const { id } = await params;
  await connectDB();

  const deleted = await FamilyMember.findOneAndDelete({ _id: id, userId: auth.userId });
  if (!deleted) {
    return NextResponse.json({ error: 'Family profile not found.' }, { status: 404 });
  }

  // Unassign medicines linked to the removed family profile rather than silently deleting them
  await PatientMedicine.updateMany(
    { userId: auth.userId, familyMemberId: id },
    { $unset: { familyMemberId: 1 } }
  );

  await recordAudit({
    actorUserId: auth.userId,
    actorRole: auth.role,
    action: 'patient.family.delete',
    targetType: 'FamilyMember',
    targetId: id,
    ip: extractClientIp(request),
  });

  return NextResponse.json({ deleted: true });
}
