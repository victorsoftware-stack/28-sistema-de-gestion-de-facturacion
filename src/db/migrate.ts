import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from './index';

/**
 * Ejecuta las migraciones versionadas de ./drizzle contra DIRECT_URL.
 * Uso: npm run db:migrate
 */
async function main() {
  const { db, sql } = createDb(process.env.DIRECT_URL ?? process.env.DATABASE_URL);
  try {
    console.log('Aplicando migraciones...');
    await migrate(db, { migrationsFolder: './drizzle' });
    console.log('Migraciones aplicadas correctamente.');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error('Error aplicando migraciones:', err);
  process.exit(1);
});