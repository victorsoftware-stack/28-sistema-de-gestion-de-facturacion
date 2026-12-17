import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';

export async function GET() {
  const { errorResponse } = await requireApiAuth('audit:read');
  if (errorResponse) return errorResponse;

  try {
    const { db } = getDb();
    const logs = await db
      .select({
        id: schema.auditLog.id,
        action: schema.auditLog.action,
        entityType: schema.auditLog.entityType,
        entityId: schema.auditLog.entityId,
        details: schema.auditLog.details,
        ipAddress: schema.auditLog.ipAddress,
        createdAt: schema.auditLog.createdAt,
        userName: schema.users.name,
        userEmail: schema.users.email,
      })
      .from(schema.auditLog)
      .leftJoin(schema.users, eq(schema.auditLog.userId, schema.users.id))
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(150);

    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}
