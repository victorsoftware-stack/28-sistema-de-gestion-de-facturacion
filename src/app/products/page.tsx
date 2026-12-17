import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/rbac';
import { AppShell } from '@/components/layout/AppShell';
import { ProductsClient } from '@/components/products/ProductsClient';

export default async function ProductsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!hasPermission(user.role, 'products:read')) redirect('/invoices');

  return (
    <AppShell user={user}>
      <ProductsClient user={user} />
    </AppShell>
  );
}
