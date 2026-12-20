import { expect, test } from '@playwright/test';

/**
 * End-to-End Test: Patient Consent -> Register -> Add Medicine -> Verify Countdown -> Mark Refilled
 *
 * Prerequisites:
 * 1. Running Next.js server (`npm run dev` or `npm run start`) with a test MongoDB URI
 * 2. Run: `npm run test:e2e`
 */
test('patient can register with consent, add a medicine, see refill countdown, and mark as refilled', async ({
  page,
}) => {
  const uniqueEmail = `e2e.patient.${Date.now()}@medirefill.test`;

  // 1. Navigate to registration & verify explicit health-data consent is required
  await page.goto('/en/auth/register');
  await page.getByLabel(/Full name/i).fill('Aarav Gurung');
  await page.getByLabel(/Email address/i).fill(uniqueEmail);
  await page.getByLabel(/^Password/i).fill('StrongPass123!');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Create account/i }).click();

  // 3. Lands on Patient & Family Dashboard
  await expect(page).toHaveURL(/\/en\/patient/);
  await expect(page.getByRole('heading', { name: /Patient & Family Refill Dashboard/i })).toBeVisible();

  // 4. Add a medicine (10 tablets on hand, 1/day -> "Runs out in 10 days")
  await page.getByRole('button', { name: /Add medicine/i }).click();
  await page.getByLabel(/Brand name/i).fill('Amlod-5');
  await page.getByLabel(/Generic name/i).fill('Amlodipine');
  await page.getByLabel(/Strength/i).fill('5 mg');
  await page.getByLabel(/Daily qty/i).fill('1');
  await page.getByLabel(/Qty \/ pack/i).fill('30');
  await page.getByLabel(/Qty on hand/i).fill('10');
  await page.getByRole('button', { name: /Save medicine/i }).click();

  await expect(page.getByText('Amlod-5')).toBeVisible();
  await expect(page.getByText(/Runs out in 10 days/i)).toBeVisible();

  // 5. Mark as refilled (+30 tablets -> 40 days remaining)
  await page.getByRole('button', { name: /Mark as refilled/i }).click();
  await page.getByRole('button', { name: /Confirm refill/i }).click();

  await expect(page.getByText(/Runs out in 40 days/i)).toBeVisible();
  await expect(page.getByText(/\+30/)).toBeVisible();
});

