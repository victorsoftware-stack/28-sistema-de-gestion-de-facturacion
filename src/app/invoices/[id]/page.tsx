import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { AppShell } from '@/components/layout/AppShell';
import { InvoiceDetailClient } from '@/components/invoices/InvoiceDetailClient';

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  const { id } = await params;

  return (
    <AppShell user={user}>
      <InvoiceDetailClient invoiceId={Number(id)} user={user} />
    </AppShell>
  );
}
