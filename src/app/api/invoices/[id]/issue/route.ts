import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { issueDraftInvoice } from '@/lib/billing/service';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('invoices:issue');
  if (errorResponse) return errorResponse;

  const ip = getClientIp(request);
  const rl = checkRateLimit(`issue:${user.id}:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  try {
    const { id } = await params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: 'Invalid invoice ID' }, { status: 400 });
    }

    const { db } = getDb();
    const issued = await issueDraftInvoice(db, invoiceId, user.id, ip);
    return NextResponse.json({ invoice: issued });
  } catch (err) {
    return handleApiError(err);
  }
}
