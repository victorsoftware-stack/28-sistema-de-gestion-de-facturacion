import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AppShell } from '@/components/layout/AppShell';
import { InvoicesClient } from '@/components/invoices/InvoicesClient';

export default async function InvoicesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return (
    <AppShell user={user}>
      <InvoicesClient user={user} />
    </AppShell>
  );
}
