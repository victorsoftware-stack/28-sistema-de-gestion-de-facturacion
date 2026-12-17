import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getEnv } from '@/lib/env';
import type { SessionUser, UserRole } from './rbac';

function getSecretKey(): Uint8Array {
  const env = getEnv();
  const secret =
    env.AUTH_SECRET ??
    (env.NODE_ENV !== 'production'
      ? 'facturapro-dev-only-secret-change-in-production-32chars'
      : undefined);

  if (!secret) {
    throw new Error('AUTH_SECRET is required in production');
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  const env = getEnv();
  return new SignJWT({
    sub: String(user.id),
    email: user.email,
    name: user.name,
    role: user.role,
    clientId: user.clientId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${env.SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || !payload.email || !payload.role) {
      return null;
    }
    return {
      id: Number(payload.sub),
      email: String(payload.email),
      name: String(payload.name ?? ''),
      role: payload.role as UserRole,
      clientId: payload.clientId !== null && payload.clientId !== undefined ? Number(payload.clientId) : null,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const env = getEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function getSessionCookieOptions() {
  const env = getEnv();
  return {
    name: env.SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: env.SESSION_MAX_AGE_SECONDS,
  };
}
