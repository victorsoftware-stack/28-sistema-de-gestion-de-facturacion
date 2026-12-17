import { NextResponse } from 'next/server';
import { getSessionCookieOptions } from '@/lib/auth/session';

export async function POST() {
  const cookieOpts = getSessionCookieOptions();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieOpts.name, '', { ...cookieOpts, maxAge: 0 });
  return response;
}
