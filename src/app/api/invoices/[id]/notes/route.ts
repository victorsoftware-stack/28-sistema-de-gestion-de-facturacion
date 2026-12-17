import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { createCreditOrDebitNote } from '@/lib/billing/service';
import { getClientIp } from '@/lib/security/rate-limit';

const noteSchema = z.object({
  type: z.enum(['credit_note', 'debit_note']),
  reason: z.string().min(3).max(500),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('invoices:void');
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: 'Invalid invoice ID' }, { status: 400 });
    }

    const body = await request.json();
    const parsed = noteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const note = await createCreditOrDebitNote(
      db,
      invoiceId,
      user.id,
      parsed.data.type,
      parsed.data.reason,
      getClientIp(request),
    );
    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
