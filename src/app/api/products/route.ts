import { NextResponse } from 'next/server';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { getClientIp } from '@/lib/security/rate-limit';

const createProductSchema = z.object({
  sku: z.string().min(2).max(40),
  name: z.string().min(2).max(160),
  description: z.string().max(400).nullable().optional(),
  unitOfMeasure: z.string().min(1).max(20).default('unit'),
  unitPrice: z.coerce.number().min(0),
  taxRateId: z.number().int().positive().nullable().optional(),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth('products:read');
  if (errorResponse) return errorResponse;

  try {
    const { db } = getDb();
    const products = await db
      .select({
        id: schema.products.id,
        sku: schema.products.sku,
        name: schema.products.name,
        description: schema.products.description,
        unitOfMeasure: schema.products.unitOfMeasure,
        unitPrice: schema.products.unitPrice,
        taxRateId: schema.products.taxRateId,
        taxRateName: schema.taxRates.name,
        taxRateValue: schema.taxRates.rate,
        active: schema.products.active,
      })
      .from(schema.products)
      .leftJoin(schema.taxRates, eq(schema.products.taxRateId, schema.taxRates.id))
      .where(eq(schema.products.active, true))
      .orderBy(desc(schema.products.createdAt));

    return NextResponse.json({ products });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireApiAuth('products:write');
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const [created] = await db
      .insert(schema.products)
      .values({
        sku: sanitizePlainText(parsed.data.sku, 40).toUpperCase(),
        name: sanitizePlainText(parsed.data.name, 160),
        description: sanitizePlainText(parsed.data.description, 400) || null,
        unitOfMeasure: sanitizePlainText(parsed.data.unitOfMeasure, 20),
        unitPrice: parsed.data.unitPrice.toFixed(6),
        taxRateId: parsed.data.taxRateId ?? null,
      })
      .returning();

    await db.insert(schema.auditLog).values({
      userId: user.id,
      action: 'product.created',
      entityType: 'product',
      entityId: String(created.id),
      details: { sku: created.sku, unitPrice: created.unitPrice },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
