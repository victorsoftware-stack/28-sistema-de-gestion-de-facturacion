import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { AuditClient } from '@/components/audit/AuditClient';

export default async function AuditPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasPermission(user.role, 'audit:read')) redirect('/invoices');

  return (
    <AppShell user={user}>
      <AuditClient />
    </AppShell>
  );
}
