/**
 * Optional standalone node-cron worker for self-hosted / VPS deployments.
 *
 * On Vercel, prefer `vercel.json` Cron Jobs hitting `/api/cron/reminders` and
 * `/api/cron/pharmacy-digest` with `Authorization: Bearer <CRON_SECRET>`.
 *
 * Migrating later to n8n or BullMQ:
 * - n8n: Add a Schedule Trigger (Asia/Kathmandu 07:00) -> HTTP Request POST to
 *   `/api/cron/reminders` and `/api/cron/pharmacy-digest` with the Bearer header.
 * - BullMQ / Upstash QStash: Enqueue one job per due reminder or per pharmacy so
 *   provider rate limits and retries scale horizontally across workers.
 */

import fs from 'node:fs';
if (fs.existsSync('.env.local') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env.local');
} else if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}
import cron from 'node-cron';
import { connectDB } from '../src/lib/db';
import { runPatientReminderEngine } from '../src/lib/engine/reminder-engine';
import { runPharmacyDailyDigest } from '../src/lib/engine/pharmacy-digest';

async function start() {
  await connectDB();
  console.log('MediRefill local node-cron worker started (Asia/Kathmandu schedule).');

  // Every day at 07:00 Asia/Kathmandu
  cron.schedule(
    '0 7 * * *',
    async () => {
      await runPatientReminderEngine(new Date());
    },
    { timezone: 'Asia/Kathmandu' }
  );

  // Every day at 07:30 Asia/Kathmandu
  cron.schedule(
    '30 7 * * *',
    async () => {
      await runPharmacyDailyDigest(new Date());
    },
    { timezone: 'Asia/Kathmandu' }
  );
}

start().catch((err) => {
  console.error('Cron worker failed to start:', err);
  process.exit(1);
});
