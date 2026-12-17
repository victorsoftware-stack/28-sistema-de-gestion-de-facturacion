import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { getDashboardMetrics } from '@/lib/billing/service';

export async function GET() {
  const { user, errorResponse } = await requireApiAuth('invoices:read');
  if (errorResponse) return errorResponse;

  try {
    const { db } = getDb();
    const clientFilter = user.role === 'client' ? (user.clientId ?? -1) : null;
    const metrics = await getDashboardMetrics(db, clientFilter);
    return NextResponse.json(metrics);
  } catch (err) {
    return handleApiError(err);
  }
}
