import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { SettingsClient } from '@/components/settings/SettingsClient';

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasPermission(user.role, 'settings:write')) redirect('/invoices');

  return (
    <AppShell user={user}>
      <SettingsClient />
    </AppShell>
  );
}
