import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { MedicineCatalog } from '@/models/MedicineCatalog';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();

  await connectDB();

  const filter = q
    ? {
        $or: [
          { genericName: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
          { brandNames: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
          { strength: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
        ],
      }
    : {};

  const items = await MedicineCatalog.find(filter).sort({ genericName: 1 }).limit(30).lean();

  return NextResponse.json({
    items: items.map((i) => ({
      id: i._id.toString(),
      genericName: i.genericName,
      brandNames: i.brandNames,
      strength: i.strength,
      form: i.form,
      unit: i.unit,
      isPrescriptionOnly: i.isPrescriptionOnly,
      therapeuticCategory: i.therapeuticCategory ?? null,
    })),
  });
}
