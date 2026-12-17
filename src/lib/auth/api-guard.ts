import { NextResponse } from 'next/server';
import { getSessionUser } from './session';
import { hasPermission, type Permission, type SessionUser } from './rbac';
import { BillingError } from '@/lib/billing/service';

export async function requireApiAuth(
  permission?: Permission,
): Promise<{ user: SessionUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return { errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  if (permission && !hasPermission(user.role, permission)) {
    return { errorResponse: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  return { user };
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof BillingError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
  }
  console.error('[API Error]', err);
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}
