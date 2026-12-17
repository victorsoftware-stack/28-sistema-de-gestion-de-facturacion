import { NextResponse } from 'next/server';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { getClientIp } from '@/lib/security/rate-limit';

const createClientSchema = z.object({
  taxIdType: z.enum(['NIT', 'RUT', 'VAT', 'DNI', 'OTHER']).default('NIT'),
  taxId: z.string().min(3).max(40),
  personType: z.enum(['legal', 'natural']).default('legal'),
  name: z.string().min(2).max(160),
  email: z.string().email().nullable().optional().or(z.literal('')),
  phone: z.string().max(40).nullable().optional(),
  addressLine1: z.string().max(200).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  postalCode: z.string().max(20).nullable().optional(),
  country: z.string().max(80).nullable().optional(),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth('clients:read');
  if (errorResponse) return errorResponse;

  try {
    const { db } = getDb();
    const clients = await db
      .select()
      .from(schema.clients)
      .where(eq(schema.clients.active, true))
      .orderBy(desc(schema.clients.createdAt));

    return NextResponse.json({ clients });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireApiAuth('clients:write');
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const [created] = await db
      .insert(schema.clients)
      .values({
        taxIdType: parsed.data.taxIdType,
        taxId: sanitizePlainText(parsed.data.taxId, 40),
        personType: parsed.data.personType,
        name: sanitizePlainText(parsed.data.name, 160),
        email: parsed.data.email ? parsed.data.email.trim().toLowerCase() : null,
        phone: sanitizePlainText(parsed.data.phone, 40) || null,
        addressLine1: sanitizePlainText(parsed.data.addressLine1, 200) || null,
        city: sanitizePlainText(parsed.data.city, 80) || null,
        postalCode: sanitizePlainText(parsed.data.postalCode, 20) || null,
        country: sanitizePlainText(parsed.data.country, 80) || null,
      })
      .returning();

    await db.insert(schema.auditLog).values({
      userId: user.id,
      action: 'client.created',
      entityType: 'client',
      entityId: String(created.id),
      details: { name: created.name, taxId: created.taxId },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ client: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
