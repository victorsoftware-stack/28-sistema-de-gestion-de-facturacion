import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { InvoiceBuilderClient } from '@/components/invoices/InvoiceBuilderClient';

export default async function NewInvoicePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasPermission(user.role, 'invoices:write')) redirect('/invoices');

  return (
    <AppShell user={user}>
      <InvoiceBuilderClient />
    </AppShell>
  );
}
