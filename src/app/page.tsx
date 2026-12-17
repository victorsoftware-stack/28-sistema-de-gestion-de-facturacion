import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardClient } from '@/components/dashboard/DashboardClient';

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role === 'client') {
    redirect('/invoices');
  }

  return (
    <AppShell user={user}>
      <DashboardClient />
    </AppShell>
  );
}
