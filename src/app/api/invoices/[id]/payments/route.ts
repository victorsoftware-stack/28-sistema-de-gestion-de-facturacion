import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { recordPayment } from '@/lib/billing/service';
import { getClientIp } from '@/lib/security/rate-limit';

const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
  method: z.enum(['transfer', 'card', 'cash', 'paypal', 'other']).default('transfer'),
  reference: z.string().max(120).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('payments:write');
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: 'Invalid invoice ID' }, { status: 400 });
    }

    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const result = await recordPayment(db, invoiceId, user.id, parsed.data, getClientIp(request));
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
