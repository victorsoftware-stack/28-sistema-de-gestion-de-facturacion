import { NextResponse } from 'next/server';
import { z } from 'zod';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { canAccessClientResource } from '@/lib/auth/rbac';
import { updateDraftInvoice } from '@/lib/billing/service';
import { getClientIp } from '@/lib/security/rate-limit';

const updateSchema = z.object({
  clientId: z.number().int().positive().optional(),
  paymentTerms: z.enum(['cash', 'net_15', 'net_30', 'net_60']).optional(),
  discountType: z.enum(['none', 'percentage', 'fixed']).optional(),
  discountValue: z.coerce.number().min(0).optional(),
  notes: z.string().max(1000).nullable().optional(),
  lines: z
    .array(
      z.object({
        productId: z.number().int().positive().nullable().optional(),
        description: z.string().min(1).max(300),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0).optional(),
        discountPercent: z.coerce.number().min(0).max(100).optional(),
        taxRateId: z.number().int().positive().nullable().optional(),
      }),
    )
    .min(1)
    .optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('invoices:read');
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: 'Invalid invoice ID' }, { status: 400 });
    }

    const { db } = getDb();
    const [invoice] = await db
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.id, invoiceId))
      .limit(1);

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    if (!canAccessClientResource(user, invoice.clientId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(eq(schema.clients.id, invoice.clientId))
      .limit(1);

    const [company] = await db.select().from(schema.companySettings).limit(1);

    const lines = await db
      .select()
      .from(schema.invoiceLines)
      .where(eq(schema.invoiceLines.invoiceId, invoiceId))
      .orderBy(asc(schema.invoiceLines.position));

    const payments = await db
      .select()
      .from(schema.payments)
      .where(eq(schema.payments.invoiceId, invoiceId))
      .orderBy(desc(schema.payments.paidAt));

    return NextResponse.json({ invoice, client, company, lines, payments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('invoices:write');
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: 'Invalid invoice ID' }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const updated = await updateDraftInvoice(db, invoiceId, user.id, parsed.data, getClientIp(request));
    return NextResponse.json({ invoice: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
