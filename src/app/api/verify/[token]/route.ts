import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    if (!token || token.length < 8) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 });
    }

    const { db } = getDb();
    const [doc] = await db
      .select({
        number: schema.invoices.number,
        type: schema.invoices.type,
        status: schema.invoices.status,
        issueDate: schema.invoices.issueDate,
        currency: schema.invoices.currency,
        total: schema.invoices.total,
        clientName: schema.clients.name,
        clientTaxId: schema.clients.taxId,
      })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(eq(schema.invoices.verificationToken, token))
      .limit(1);

    if (!doc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    return NextResponse.json({ document: doc });
  } catch (err) {
    console.error('[Verify Error]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
