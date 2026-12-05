/**
 * Fallback migration runner for machines that cannot download Prisma's schema engine.
 * Do not mix with `prisma migrate deploy` on the same database.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dir = fileURLToPath(new URL('../prisma/migrations', import.meta.url));
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? 'postgresql://trove:trove@127.0.0.1:5432/trove',
});
await client.connect();
await client.query('SELECT pg_advisory_lock(727001)');
await client.query(
  'CREATE TABLE IF NOT EXISTS "_trove_migrations" (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())',
);
for (const name of readdirSync(dir)
  .filter((n) => statSync(`${dir}/${n}`).isDirectory())
  .sort()) {
  const done = await client.query('SELECT 1 FROM "_trove_migrations" WHERE name=$1', [name]);
  if (done.rowCount) continue;
  await client.query('BEGIN');
  await client.query(readFileSync(`${dir}/${name}/migration.sql`, 'utf8'));
  await client.query('INSERT INTO "_trove_migrations"(name) VALUES ($1)', [name]);
  await client.query('COMMIT');
  console.log(`applied ${name}`);
}
await client.end();
