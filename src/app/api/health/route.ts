import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';

export async function GET() {
  try {
    const { db } = getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('[Healthcheck]', err);
    return NextResponse.json({ status: 'error', database: 'disconnected' }, { status: 503 });
  }
}
