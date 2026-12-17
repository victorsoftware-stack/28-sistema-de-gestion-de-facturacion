import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { compareSync } from 'bcryptjs';
import { getDb, schema } from '@/db';
import { createSessionToken, getSessionCookieOptions } from '@/lib/auth/session';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many login attempts. Please wait.' }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email or password format' }, { status: 400 });
    }

    const { db } = getDb();
    const email = parsed.data.email.trim().toLowerCase();
    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (!user || !user.active || !compareSync(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      clientId: user.clientId ?? null,
    };

    const token = await createSessionToken(sessionUser);
    const cookieOpts = getSessionCookieOptions();

    await db.insert(schema.auditLog).values({
      userId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: String(user.id),
      details: { role: user.role },
      ipAddress: ip,
    });

    const response = NextResponse.json({ user: sessionUser });
    response.cookies.set(cookieOpts.name, token, cookieOpts);
    return response;
  } catch (err) {
    console.error('[Login Error]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
