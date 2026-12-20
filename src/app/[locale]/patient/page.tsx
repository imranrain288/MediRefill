import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { PatientDashboardClient } from '@/components/patient/PatientDashboardClient';

export default async function PatientPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect(`/${locale}/auth/login`);
  }
  if (session.user.role !== 'patient' && session.user.role !== 'admin') {
    redirect(`/${locale}/pharmacy`);
  }

  return <PatientDashboardClient />;
}
