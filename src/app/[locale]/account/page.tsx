import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { PrivacySettingsClient } from '@/components/account/PrivacySettingsClient';

export default async function AccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect(`/${locale}/auth/login`);
  }

  return <PrivacySettingsClient />;
}
