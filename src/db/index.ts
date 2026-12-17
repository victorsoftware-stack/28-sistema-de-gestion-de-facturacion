import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { getEnv } from '@/lib/env';

export type Db = PostgresJsDatabase<typeof schema>;

/**
 * Crea una conexión postgres.js con pooling adaptado a Neon.
 * - `DATABASE_URL` debe ser la URL pooled de Neon (con `-pooler` en el host),
 *   con `sslmode=require`.
 * - `DIRECT_URL` se usa solo para migraciones.
 */
export function createDb(connectionString?: string): { db: Db; sql: postgres.Sql } {
  const env = getEnv();
  const url = connectionString ?? env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL no está configurada. Define la variable de entorno o usa setEnvForTesting en tests.');
  }
  const sql = postgres(url, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 15,
    ssl: 'require',
    transform: {
      // Los NUMERIC llegan como string; los mantenemos como string para
      // que decimal.js haga los cálculos exactos.
    },
  });
  const db = drizzle(sql, { schema });
  return { db, sql };
}

// Conexión perezosa de singleton para el runtime de Next.js (evita abrir
// múltiples pools en dev con recarga rápida de módulos).
let singleton: { db: Db; sql: postgres.Sql } | null = null;

export function getDb(): { db: Db; sql: postgres.Sql } {
  if (!singleton) {
    singleton = createDb();
  }
  return singleton;
}

export { schema };