import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { canAccessClientResource } from '@/lib/auth/rbac';
import { generateInvoicePdf } from '@/lib/billing/pdf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await requireApiAuth('invoices:read');
  if (errorResponse) return errorResponse;

  const ip = getClientIp(request);
  const rl = checkRateLimit(`pdf:${user.id}:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many PDF requests' }, { status: 429 });
  }

  try {
    const { id } = await params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: 'Invalid invoice ID' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const lang = searchParams.get('lang') === 'en' ? 'en' : 'es';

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

    const pdfBytes = await generateInvoicePdf(
      {
        number: invoice.number,
        type: invoice.type,
        status: invoice.status,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        currency: invoice.currency,
        subtotal: invoice.subtotal,
        discountTotal: invoice.discountTotal,
        taxTotal: invoice.taxTotal,
        total: invoice.total,
        amountPaid: invoice.amountPaid,
        verificationToken: invoice.verificationToken,
        notes: invoice.notes,
        company: {
          legalName: company?.legalName ?? 'FacturaPro',
          taxId: company?.taxId ?? '',
          addressLine1: company?.addressLine1 ?? '',
          city: company?.city ?? '',
          country: company?.country ?? '',
          email: company?.email ?? '',
          phone: company?.phone ?? null,
        },
        client: {
          name: client?.name ?? '',
          taxIdType: client?.taxIdType ?? 'NIT',
          taxId: client?.taxId ?? '',
          email: client?.email ?? null,
          addressLine1: client?.addressLine1 ?? null,
          city: client?.city ?? null,
          country: client?.country ?? null,
        },
        lines,
      },
      lang,
    );

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${invoice.number}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
