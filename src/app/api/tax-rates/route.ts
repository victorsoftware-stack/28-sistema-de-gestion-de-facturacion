import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { sanitizePlainText } from '@/lib/security/sanitize';

const createTaxSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(80),
  type: z.enum(['iva', 'exempt', 'excluded', 'retention']).default('iva'),
  ratePercent: z.coerce.number().min(0).max(100),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth('products:read');
  if (errorResponse) return errorResponse;

  try {
    const { db } = getDb();
    const taxRates = await db
      .select()
      .from(schema.taxRates)
      .where(eq(schema.taxRates.active, true));
    return NextResponse.json({ taxRates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const { errorResponse } = await requireApiAuth('products:write');
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createTaxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const decimalRate = (parsed.data.ratePercent / 100).toFixed(4);
    const [created] = await db
      .insert(schema.taxRates)
      .values({
        code: sanitizePlainText(parsed.data.code, 20).toUpperCase(),
        name: sanitizePlainText(parsed.data.name, 80),
        type: parsed.data.type,
        rate: decimalRate,
        active: true,
      })
      .returning();

    return NextResponse.json({ taxRate: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
