import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { convertQuoteToInvoice } from '@/lib/billing/service';
import { getClientIp } from '@/lib/security/rate-limit';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('invoices:issue');
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const quoteId = Number(id);
    if (!Number.isInteger(quoteId) || quoteId <= 0) {
      return NextResponse.json({ error: 'Invalid quote ID' }, { status: 400 });
    }

    const { db } = getDb();
    const invoice = await convertQuoteToInvoice(db, quoteId, user.id, getClientIp(request));
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
