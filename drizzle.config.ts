import { defineConfig } from 'drizzle-kit';

/**
 * Configuración de drizzle-kit.
 * - `db:migrate` usa DIRECT_URL (conexión directa a Neon, sin pooling).
 * - `db:generate` solo necesita el esquema, no conecta.
 */
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
  strict: true,
  verbose: true,
});