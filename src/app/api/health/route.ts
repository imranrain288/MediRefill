import { NextResponse } from 'next/server';
import { NEPAL_TIMEZONE, getNepalDateKey, formatNepalDate } from '@/lib/timezone';

export async function GET() {
  const now = new Date();
  return NextResponse.json({
    status: 'ok',
    service: 'MediRefill',
    timezone: NEPAL_TIMEZONE,
    nepalDateAD: getNepalDateKey(now),
    nepalDateBS: formatNepalDate(now, { locale: 'en', calendar: 'BS' }),
  });
}
