import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { ClientsClient } from '@/components/clients/ClientsClient';

export default async function ClientsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasPermission(user.role, 'clients:read')) redirect('/invoices');

  return (
    <AppShell user={user}>
      <ClientsClient user={user} />
    </AppShell>
  );
}
