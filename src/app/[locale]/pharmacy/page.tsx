import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { PharmacyDashboardClient } from '@/components/pharmacy/PharmacyDashboardClient';

export default async function PharmacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect(`/${locale}/auth/login`);
  }
  if (
    session.user.role !== 'pharmacy_owner' &&
    session.user.role !== 'pharmacy_staff' &&
    session.user.role !== 'admin'
  ) {
    redirect(`/${locale}/patient`);
  }

  return <PharmacyDashboardClient />;
}
