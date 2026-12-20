import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { verifyCronAuth } from '@/lib/auth-guard';
import { runPatientReminderEngine } from '@/lib/engine/reminder-engine';

async function handle(request: Request) {
  if (!verifyCronAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 });
  }

  await connectDB();
  const summary = await runPatientReminderEngine(new Date());
  return NextResponse.json({ ok: true, summary });
}

// Vercel Cron issues GET requests; external schedulers/n8n can use POST
export { handle as GET, handle as POST };
