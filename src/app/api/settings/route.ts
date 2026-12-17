import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { getClientIp } from '@/lib/security/rate-limit';

const settingsSchema = z.object({
  legalName: z.string().min(2).max(160),
  taxId: z.string().min(3).max(40),
  currency: z.enum(['USD', 'EUR', 'COP', 'MXN']),
  email: z.string().email(),
  phone: z.string().max(40).nullable().optional(),
  addressLine1: z.string().min(2).max(200),
  city: z.string().min(2).max(80),
  country: z.string().min(2).max(80),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth('invoices:read');
  if (errorResponse) return errorResponse;

  try {
    const { db } = getDb();
    const [settings] = await db.select().from(schema.companySettings).limit(1);
    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  const { user, errorResponse } = await requireApiAuth('settings:write');
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }

    const { db } = getDb();
    const [updated] = await db
      .update(schema.companySettings)
      .set({
        legalName: sanitizePlainText(parsed.data.legalName, 160),
        taxId: sanitizePlainText(parsed.data.taxId, 40),
        currency: parsed.data.currency,
        email: parsed.data.email.trim().toLowerCase(),
        phone: sanitizePlainText(parsed.data.phone, 40) || null,
        addressLine1: sanitizePlainText(parsed.data.addressLine1, 200),
        city: sanitizePlainText(parsed.data.city, 80),
        country: sanitizePlainText(parsed.data.country, 80),
        updatedAt: new Date(),
      })
      .where(eq(schema.companySettings.id, 1))
      .returning();

    await db.insert(schema.auditLog).values({
      userId: user.id,
      action: 'settings.updated',
      entityType: 'company_settings',
      entityId: '1',
      details: { currency: updated.currency, legalName: updated.legalName },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
