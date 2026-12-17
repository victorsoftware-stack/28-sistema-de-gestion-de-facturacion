import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { createInvoiceDraftOrIssue } from '@/lib/billing/service';
import { getClientIp } from '@/lib/security/rate-limit';

const lineSchema = z.object({
  productId: z.number().int().positive().nullable().optional(),
  description: z.string().min(1).max(300),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0).optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
  taxRateId: z.number().int().positive().nullable().optional(),
});

const createInvoiceSchema = z.object({
  type: z.enum(['invoice', 'quote']).default('invoice'),
  clientId: z.number().int().positive(),
  issueDate: z.string().datetime().optional(),
  paymentTerms: z.enum(['cash', 'net_15', 'net_30', 'net_60']).default('net_30'),
  discountType: z.enum(['none', 'percentage', 'fixed']).default('none'),
  discountValue: z.coerce.number().min(0).default(0),
  notes: z.string().max(1000).nullable().optional(),
  lines: z.array(lineSchema).min(1),
  issueImmediately: z.boolean().default(false),
});

export async function GET(request: Request) {
  const { user, errorResponse } = await requireApiAuth('invoices:read');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();
    const status = searchParams.get('status')?.trim();
    const type = searchParams.get('type')?.trim();

    const { db } = getDb();
    const conditions = [];

    // Anti-IDOR: el cliente solo ve sus propias facturas
    if (user.role === 'client') {
      conditions.push(eq(schema.invoices.clientId, user.clientId ?? -1));
    }

    if (status && status !== 'all') {
      conditions.push(eq(schema.invoices.status, status as typeof schema.invoices.$inferSelect.status));
    }
    if (type && type !== 'all') {
      conditions.push(eq(schema.invoices.type, type as typeof schema.invoices.$inferSelect.type));
    }
    if (search) {
      conditions.push(
        or(
          ilike(schema.invoices.number, `%${search}%`),
          ilike(schema.clients.name, `%${search}%`),
          ilike(schema.clients.taxId, `%${search}%`),
        ),
      );
    }

    const rows = await db
      .select({
        id: schema.invoices.id,
        number: schema.invoices.number,
        type: schema.invoices.type,
        status: schema.invoices.status,
        clientId: schema.invoices.clientId,
        clientName: schema.clients.name,
        clientTaxId: schema.clients.taxId,
        issueDate: schema.invoices.issueDate,
        dueDate: schema.invoices.dueDate,
        currency: schema.invoices.currency,
        subtotal: schema.invoices.subtotal,
        discountTotal: schema.invoices.discountTotal,
        taxTotal: schema.invoices.taxTotal,
        total: schema.invoices.total,
        amountPaid: schema.invoices.amountPaid,
        verificationToken: schema.invoices.verificationToken,
      })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.invoices.createdAt))
      .limit(200);

    return NextResponse.json({ invoices: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireApiAuth('invoices:write');
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { db } = getDb();
    const created = await createInvoiceDraftOrIssue(
      db,
      user.id,
      {
        ...parsed.data,
        issueDate: parsed.data.issueDate ? new Date(parsed.data.issueDate) : new Date(),
      },
      getClientIp(request),
    );

    return NextResponse.json({ invoice: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
