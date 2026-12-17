import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { ReportsClient } from '@/components/reports/ReportsClient';

export default async function ReportsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasPermission(user.role, 'reports:read')) redirect('/invoices');

  return (
    <AppShell user={user}>
      <ReportsClient />
    </AppShell>
  );
}
