# MediRefill Nepal — Architecture, Schemas & Roadmap

This document captures the product architecture, data model, API contract, reminder engine design, testing plan, and Phase 2/3 roadmap for **MediRefill**.

---

## 1. Product Summary & Key Assumptions

**MediRefill** connects two complementary needs in Nepal without crossing into medical advice or online pharmacy delivery:
- **Patient & Family Side**: Helps individuals and family caregivers (e.g., adult children managing chronic blood-pressure, diabetes, or thyroid prescriptions for parents) track supply on hand, see automatic *"runs out in X days"* countdowns, receive advance refill reminders, and log refills in one tap.
- **Pharmacy Side**: Helps community pharmacies track batch-level inventory, purchase/selling prices, MRP, suppliers, stock movements, and **FEFO (First-Expired, First-Out)** expiry priorities with daily low-stock and expiry email digests.

### Key Architectural Assumptions
1. **Not Medical Advice / No Dispensing**: The app stores user-entered schedules verbatim and computes arithmetic run-out projections only. It never recommends dosages, clinical substitutions, or diagnoses, and never conducts e-commerce or prescription delivery.
2. **Strict Data Isolation**: Pharmacy roles (`pharmacy_owner`, `pharmacy_staff`) are blocked at the RBAC guard layer (`requireAuth(['patient', 'admin'])`) from every patient route. Pharmacies only ever see aggregate anonymous demand in Phase 2.
3. **Time & Calendar**: All timestamps in MongoDB are UTC Gregorian `Date` objects. Business day boundaries (refill countdowns, expiry buckets, daily digests) are computed in `Asia/Kathmandu` (UTC+05:45, no DST). Bikram Sambat (वि.सं. BS) is rendered dynamically via a deterministic Panchanga lookup table (`src/lib/timezone.ts`).
4. **Encryption at Rest**: Sensitive personal fields (`PatientMedicine.brandNameEncrypted`, `genericNameEncrypted`, `dosageScheduleEncrypted`, `notesEncrypted`, `FamilyMember.dateOfBirthEncrypted`, `notesEncrypted`, `RefillEvent.notesEncrypted`) are encrypted in the application layer using **AES-256-GCM** with random 96-bit IVs (`src/lib/crypto.ts`). Queryable fields (`userId`, `active`, `nextRefillDate`) remain indexed.
5. **Email First, Nepal Channels Plug-and-Play**: Email (Nodemailer SMTP) is live in Phase 1; SMS (Sparrow/Aakash), Viber Business, and WhatsApp Cloud API are wired behind `INotificationProvider`.
6. **Rate Limiting**: Phase 1 uses an in-process sliding window (`src/lib/rate-limit.ts`); multi-instance Vercel production deployments should swap its backing store to Upstash Redis.

---

## 2. Reminder & Alert Engine Design

### Patient Refill & Daily Dose Engine (`src/lib/engine/reminder-engine.ts`)
1. **Triggering**: Scheduled daily at `07:00 Asia/Kathmandu` (`15 1 * * *` UTC in `vercel.json`) via `/api/cron/reminders` (protected by `Authorization: Bearer <CRON_SECRET>`).
2. **Finding Due Items**: Queries `PatientMedicine.find({ active: true, $or: [{ nextRefillDate: { $lte: now + 60d } }, { dailyDoseReminderEnabled: true }] })`, recalculates exact `daysRemaining` in `Asia/Kathmandu`, and extracts matching lead times via `getDueLeadDays(daysRemaining, reminderLeadDays)`.
3. **Zero Duplicate Notifications (Idempotency)**:
   - Refill reminders compute deterministic key: `refill:<medId>:lead<N>:cycle<YYYY-MM-DD>:<channel>`.
   - Daily dose reminders compute: `daily:<medId>:<nepalDateKey>:<channel>`.
   - Enforced by a **unique MongoDB index** on `Reminder.idempotencyKey`. Re-triggering the cron job never double-sends. Once the patient marks a medicine as refilled, `cycle<YYYY-MM-DD>` shifts forward to the new run-out date, naturally unlocking the next cycle's reminders.
4. **Failure Retries**: Failed dispatches set `status = 'failed'`, increment `attempts`, and set `nextRetryAt` using exponential backoff (`15 min → 60 min → 240 min`, max 3 attempts). Every cron run sweeps eligible retryable reminders.
5. **PHI-Safe Observability**: Email subject lines omit specific medicine names to protect lock-screen/inbox previews; `NotificationLog` and `logger` never store plaintext medicine names or message bodies.

### Pharmacy Daily Digest Engine (`src/lib/engine/pharmacy-digest.ts`)
- Triggered daily at `07:30 Asia/Kathmandu` (`45 1 * * *` UTC) via `/api/cron/pharmacy-digest`.
- Idempotent per pharmacy per Nepal day (`pharmacy-digest:<pharmacyId>:<nepalDateKey>`).
- Evaluates batches via `buildPharmacyAlertSummary()` (expired quarantine, ≤30d, 31–60d, 61–90d, low stock, out of stock, top FEFO sell-first list) and skips sending if zero alerts exist.

### Migrating to n8n or a Queue Later
- **n8n**: Replace Vercel Cron with an n8n Cron node (`Asia/Kathmandu`) posting to `/api/cron/reminders` and `/api/cron/pharmacy-digest` with the Bearer secret, adding Slack/Telegram ops alerting on failure.
- **BullMQ / Upstash QStash**: Decouple scanning from delivery by pushing `{ reminderId }` jobs onto per-channel queues (`email`, `sms`, `viber`, `whatsapp`) with per-provider concurrency and dead-letter queues.

---

## 3. Phase 2 & Phase 3 Roadmap

### Phase 2 (Months 2–4): Stock Finder & Nepal Messaging
- **Public Stock Finder UI** (backed by the already-scaffolded `/api/stock-finder` & `/api/stock-finder/notify`):
  - Browser geolocation (`$geoNear` 2dsphere) + 77-district fallback filter.
  - Strict privacy: only opted-in pharmacies, `in_stock / low / out_of_stock` badges, prominent *"Updated X hours ago"* freshness badge (dimming >48h stale entries), and anonymous aggregate demand panel for pharmacies.
- **Nepal Messaging Channels**:
  - Implement `SmsStubProvider` with **Sparrow SMS / Aakash SMS** API + Phone OTP login via NextAuth.
  - Implement `ViberStubProvider` (Viber Business Messages) & `WhatsAppStubProvider` (Meta Cloud API approved templates).
- **Pharmacy Staff Invites**: Owner invites `pharmacy_staff` accounts with restricted permissions (cannot delete batches or alter pharmacy profile).

### Phase 3 (Months 5–9): Pharmacy Workflow Automation & Scale
- **Purchase Bill OCR**: Upload/photograph distributor invoices (e.g., Deurali-Janta, Lomus, Quest) → Vision/OCR pipeline extracts medicine name, batch number, MFG/EXP dates, quantity, and MRP into a reviewable intake queue.
- **Barcode / GS1 DataMatrix Scanning**: Browser camera (`BarcodeDetector` / ZXing fallback) to scan strips/boxes during counter sales and stock-take, automatically recording `sold` movements against the FEFO batch.
- **Multi-Branch Pharmacy Support**: `Organization` entity owning multiple `Pharmacy` branches, inter-branch stock transfers (rebalancing near-expiry stock to higher-volume branches), and consolidated owner analytics.
- **Offline-First PWA**: IndexedDB queue for pharmacy counter stock movements during load-shedding or intermittent ISP outages in Nepal.
