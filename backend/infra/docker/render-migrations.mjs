import console from 'node:console';
import { createRequire } from 'node:module';
import process from 'node:process';
import { setTimeout } from 'node:timers/promises';
import { URL } from 'node:url';

const require = createRequire(new URL('../../packages/database/package.json', import.meta.url));
const prismaHints = {
  P1000: 'Check the Neon migration role credentials.',
  P1001: 'Check the direct Neon endpoint, network access and compute availability.',
  P1002: 'Check database timeouts and concurrent migration processes.',
  P1003: 'Check the database name on the selected Neon branch.',
  P1010: 'Check the migration role database and schema privileges.',
  P1011: 'Check TLS settings on the direct connection.',
  P1013: 'Check the format of DATABASE_MIGRATION_URL.',
  P1017: 'The server closed the connection. Check Neon availability and connection limits.',
  P3005: 'The schema already has objects. Verify schema parity and baseline only after review.',
  P3009: 'Review the unfinished Prisma migration before attempting any history repair.',
  P3018: 'Review the failed migration and its PostgreSQL error before redeploying.',
};
const pgHints = {
  '28P01': 'Check the Neon migration role credentials.',
  '28000': 'Check the Neon migration role and network access rules.',
  '3D000': 'Check the database name on the selected Neon branch.',
  '3F000': 'Check the configured migration schema.',
  '42501': 'Check database CONNECT, schema USAGE and CREATE, and object ownership.',
  '42P07': 'An object already exists. Review schema and migration history.',
  '55P03': 'Check concurrent migrations and lock_timeout.',
  '57014': 'Check statement_timeout and database load.',
  '53300': 'Check the database connection limit.',
  '57P03': 'The database is not accepting connections yet.',
  ECONNREFUSED: 'Check the direct endpoint and PostgreSQL port.',
  ECONNRESET: 'The connection closed during the database check.',
  ENOTFOUND: 'The direct endpoint did not resolve.',
  EAI_AGAIN: 'DNS lookup failed temporarily.',
  ETIMEDOUT: 'The direct connection timed out.',
  CERT_HAS_EXPIRED: 'The endpoint TLS certificate expired.',
  SELF_SIGNED_CERT_IN_CHAIN: 'TLS certificate verification failed.',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'TLS certificate verification failed.',
};

export function migrationConnection(value) {
  let url;
  try {
    url = new URL(value);
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname) throw new Error();
  } catch {
    throw new Error('Invalid URL for DATABASE_MIGRATION_URL');
  }
  if (
    url.searchParams.get('pgbouncer') === 'true' ||
    (/\.neon\.tech$/i.test(url.hostname) && /-pooler\./i.test(url.hostname))
  ) {
    throw new Error('DATABASE_MIGRATION_URL must use the direct endpoint with pooling disabled');
  }
  if (!url.searchParams.has('connect_timeout')) url.searchParams.set('connect_timeout', '15');
  return url;
}

export function captureMigrationOutput(child) {
  const result = { code: undefined, sqlState: undefined, advisoryLock: false };
  for (const stream of [child.stdout, child.stderr]) {
    let tail = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      const output = tail + chunk;
      result.code ??= output.match(/(?:^|\n)Error:\s*(P[0-9]{4})(?=[:\s])/m)?.[1];
      result.sqlState ??= output.match(/(?:^|\n)Database error code:\s*([0-9A-Z]{5})(?=\s|$)/m)?.[1];
      result.advisoryLock ||= output.includes('pg_advisory_lock');
      tail = output.slice(-256);
    });
  }
  return result;
}

export function migrationFailure(output) {
  const { code, sqlState, advisoryLock } = output;
  const hints = [
    pgHints[sqlState],
    advisoryLock && 'A migration advisory lock timed out. Check for overlapping deploys.',
    prismaHints[code],
  ].filter(Boolean);
  return [
    'Prisma migrate deploy failed.',
    code && `Prisma code ${code}.`,
    sqlState && `PostgreSQL SQLSTATE ${sqlState}.`,
    ...hints,
  ].filter(Boolean).join(' ');
}

export async function deployMigrations(start, connection, isStopping, signal) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let output;
    const result = await start(
      'migration',
      ['--max-old-space-size=128', 'node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      {
        cwd: 'packages/database',
        env: { ...process.env, DATABASE_URL: connection.href },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
      (child) => { output = captureMigrationOutput(child); },
    );
    if (isStopping() || result.code === 0) return;
    console.error('[render] ' + migrationFailure(output));
    if (attempt === 3 || !(output.code === 'P1001' || (output.code === 'P1002' && output.advisoryLock))) {
      await diagnoseMigrationConnection(connection);
      throw new Error('Database migration did not complete. Services were not started.');
    }
    const delay = attempt * 2_000;
    console.info(`[render] Retrying database migration in ${delay / 1000}s (${attempt + 1}/3)`);
    await setTimeout(delay, undefined, { signal }).catch((error) => {
      if (error.name !== 'AbortError') throw error;
    });
    if (isStopping()) return;
  }
}

export async function diagnoseMigrationConnection(connection) {
  const { Client } = require('pg');
  const client = new Client({
    connectionString: connection.href,
    connectionTimeoutMillis: 15_000,
    query_timeout: 5_000,
  });
  let stage = 'connection';
  client.on('error', () => {});
  try {
    await client.connect();
    console.info('[render] Database diagnostic: direct endpoint connection and authentication succeeded');
    stage = 'schema permissions';
    await client.query('BEGIN READ ONLY');
    const schema = connection.searchParams.get('schema') ?? 'public';
    const { rows: [permissions] } = await client.query(`
      SELECT has_schema_privilege(n.oid, 'USAGE') AS usage,
             has_schema_privilege(n.oid, 'CREATE') AS create,
             current_setting('statement_timeout')::interval = interval '0' AS statement_unlimited,
             current_setting('lock_timeout')::interval = interval '0' AS lock_unlimited
      FROM pg_namespace n WHERE n.nspname = $1
    `, [schema]);
    if (!permissions) {
      console.error('[render] Database diagnostic: target schema does not exist');
      return false;
    }
    const { usage, create, statement_unlimited, lock_unlimited } = permissions;
    console.info(`[render] Database diagnostic: schema USAGE=${usage}, CREATE=${create}, server statement_timeout=${statement_unlimited ? 'unlimited' : 'bounded'}, server lock_timeout=${lock_unlimited ? 'unlimited' : 'bounded'}`);
    stage = 'migration history';
    const { rows: [history] } = await client.query(`
      SELECT
        count(*) FILTER (WHERE c.relname = '_prisma_migrations')::integer AS prisma,
        count(*) FILTER (WHERE c.relname = '_trove_migrations')::integer AS legacy,
        count(*) FILTER (WHERE c.relname NOT IN ('_prisma_migrations', '_trove_migrations'))::integer AS tables
      FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = $1 AND c.relkind IN ('r', 'p')
    `, [schema]);
    console.info(`[render] Database diagnostic: Prisma history=${history.prisma > 0}, legacy SQL history=${history.legacy > 0}, existing application/schema tables=${history.tables}`);
    if (!history.prisma) return usage && create && !history.legacy && history.tables === 0;
    if (!usage) return false;
    const historyTable = '"' + schema.replaceAll('"', '""') + '"."_prisma_migrations"';
    const { rows: [counts] } = await client.query(`
      SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::integer AS applied,
             count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::integer AS unfinished
      FROM ${historyTable}
    `);
    console.info(`[render] Database diagnostic: applied migrations=${counts.applied}, unfinished migrations=${counts.unfinished}`);
    return counts.unfinished === 0;
  } catch (error) {
    const code = error.code;
    const known = Object.hasOwn(pgHints, code);
    const timeout = error.message === 'timeout expired' || error.message === 'Query read timeout';
    const reason = known ? `${code}. ${pgHints[code]}` : timeout ? 'Timed out.' : 'Check failed.';
    console.error(`[render] Database diagnostic: ${stage}. ${reason}`);
    return false;
  } finally {
    // Closing the connection rolls back the read-only transaction.
    await client.end().catch(() => {});
  }
}
