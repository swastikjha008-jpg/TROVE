import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import {
  captureMigrationOutput,
  migrationConnection,
  migrationFailure,
} from './render-migrations.mjs';

test('sets a default connection timeout and preserves explicit TLS and timeout settings', () => {
  const direct = 'postgresql://test:test@ep-direct.us-east-2.aws.neon.tech/trove';
  assert.equal(migrationConnection(direct).searchParams.get('connect_timeout'), '15');
  const explicit = migrationConnection(direct + '?sslmode=require&connect_timeout=30');
  assert.equal(explicit.searchParams.get('connect_timeout'), '30');
  assert.equal(explicit.searchParams.get('sslmode'), 'require');
});

test('rejects a pooled migration connection without printing the URL', () => {
  const pool = 'postgresql://test:private@ep-direct-pooler.us-east-2.aws.neon.tech/trove';
  assert.throws(() => migrationConnection(pool), {
    message: 'DATABASE_MIGRATION_URL must use the direct endpoint with pooling disabled',
  });
  assert.throws(() => migrationConnection(pool.replace('-pooler', '') + '?pgbouncer=true'));
  assert.throws(() => migrationConnection('invalid-secret'), {
    message: 'Invalid URL for DATABASE_MIGRATION_URL',
  });
});

test('captures codes across chunks without emitting connection information or SQL', () => {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const output = captureMigrationOutput({ stdout, stderr });
  stdout.end('Datasource "db": PostgreSQL database "private-name" at "private-host"');
  stderr.write('Error: P30');
  stderr.end('18\nDatabase error code: 42501\nDatabase error:\nCREATE TABLE private_table');

  const message = migrationFailure(output);
  assert.match(message, /Prisma code P3018/);
  assert.match(message, /PostgreSQL SQLSTATE 42501/);
  assert.doesNotMatch(message, /private|CREATE TABLE/);
});

test('recognizes an advisory lock timeout and discards unstructured errors', () => {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const output = captureMigrationOutput({ stdout, stderr });
  stderr.write('Error: P1002\nTimed out trying to acquire a postgres advisory lock (SELECT pg_advisory_lock(123)).');
  assert.equal(output.advisoryLock, true);
  assert.match(migrationFailure(output), /advisory lock timed out/);
  assert.doesNotMatch(migrationFailure(output), /SELECT/);
  assert.equal(migrationFailure({}), 'Prisma migrate deploy failed.');
});
