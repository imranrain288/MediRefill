import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MediRefill Nepal — Medicine Refill Reminders & Pharmacy Expiry Tracking',
  description:
    'Refill countdowns and family medicine management for patients, plus FEFO expiry and low-stock tracking for pharmacies in Nepal.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
