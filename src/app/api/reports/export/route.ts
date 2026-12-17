import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { buildCsv } from '@/lib/security/sanitize';
import { calculateBalanceDue } from '@/lib/billing/calculator';

export async function GET(request: Request) {
  const { errorResponse } = await requireApiAuth('reports:export');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get('kind') === 'payments' ? 'payments' : 'invoices';
    const { db } = getDb();

    if (kind === 'payments') {
      const rows = await db
        .select({
          receiptNumber: schema.payments.receiptNumber,
          invoiceNumber: schema.invoices.number,
          clientName: schema.clients.name,
          amount: schema.payments.amount,
          method: schema.payments.method,
          reference: schema.payments.reference,
          paidAt: schema.payments.paidAt,
        })
        .from(schema.payments)
        .innerJoin(schema.invoices, eq(schema.payments.invoiceId, schema.invoices.id))
        .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
        .orderBy(desc(schema.payments.paidAt));

      const csv = buildCsv(
        ['Receipt', 'Invoice', 'Client', 'Amount', 'Method', 'Reference', 'Paid At'],
        rows.map((r) => [
          r.receiptNumber,
          r.invoiceNumber,
          r.clientName,
          r.amount,
          r.method,
          r.reference ?? '',
          new Date(r.paidAt).toISOString(),
        ]),
      );

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="payments-report.csv"',
        },
      });
    }

    const rows = await db
      .select({
        number: schema.invoices.number,
        type: schema.invoices.type,
        status: schema.invoices.status,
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
      })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .orderBy(desc(schema.invoices.issueDate));

    const csv = buildCsv(
      [
        'Number',
        'Type',
        'Status',
        'Client',
        'Tax ID',
        'Issue Date',
        'Due Date',
        'Currency',
        'Subtotal',
        'Discount',
        'Tax',
        'Total',
        'Paid',
        'Balance',
      ],
      rows.map((r) => [
        r.number,
        r.type,
        r.status,
        r.clientName,
        r.clientTaxId,
        new Date(r.issueDate).toISOString().slice(0, 10),
        r.dueDate ? new Date(r.dueDate).toISOString().slice(0, 10) : '',
        r.currency,
        r.subtotal,
        r.discountTotal,
        r.taxTotal,
        r.total,
        r.amountPaid,
        calculateBalanceDue(r.total, r.amountPaid),
      ]),
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="invoices-report.csv"',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
