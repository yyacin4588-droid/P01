import assert from 'node:assert/strict';
import test from 'node:test';

import { buildRestorePlan } from './restore-drill.mjs';

const baseOptions = {
  stamp: '2026-11-26T00-00-00-000Z',
  stanza: 'p01',
  configPath: '/etc/p01/pgbackrest.conf',
  logDir: '/tmp/p01-restore-logs',
  volume: 'p01-restore-test',
  container: 'p01-restore-test',
  database: 'p01',
  port: 55432,
  postgresImage: 'postgres:18',
  backupImage: 'pgbackrest/pgbackrest:2.54.2',
  targetTime: 'latest',
  keepVolume: false,
};

test('latest restore uses immediate PITR and a dedicated volume', () => {
  const plan = buildRestorePlan(baseOptions);
  const restore = plan.steps.find((step) => step.name === 'restore');

  assert.equal(plan.volume, 'p01-restore-test');
  assert.ok(restore.args.includes('--type=immediate'));
  assert.ok(restore.args.includes(`${plan.volume}:/var/lib/postgresql`));
  assert.ok(!restore.args.some((arg) => arg.startsWith('--target=')));
});

test('timed restore promotes the cluster and keeps the volume on request', () => {
  const plan = buildRestorePlan({
    ...baseOptions,
    targetTime: '2026-11-26 10:00:00+00',
    keepVolume: true,
  });
  const restore = plan.steps.find((step) => step.name === 'restore');

  assert.ok(restore.args.includes('--type=time'));
  assert.ok(restore.args.includes('--target=2026-11-26 10:00:00+00'));
  assert.ok(restore.args.includes('--target-action=promote'));
  assert.ok(!plan.steps.some((step) => step.name === 'cleanup'));
});

test('password is read from the environment, never embedded in command arguments', () => {
  const plan = buildRestorePlan(baseOptions);
  const start = plan.steps.find((step) => step.name === 'start-postgres');

  assert.ok(start.args.includes('POSTGRES_PASSWORD'));
  assert.equal(start.usesPostgresPassword, true);
  assert.ok(!start.args.some((arg) => arg.startsWith('POSTGRES_PASSWORD=')));
});

test('smoke queries cover tenants, projects, audit and migrations', () => {
  const plan = buildRestorePlan(baseOptions);
  const queries = plan.steps
    .filter((step) => step.name.startsWith('smoke-'))
    .map((step) => step.args.at(-1));

  assert.equal(queries.length, 4);
  assert.ok(queries.some((query) => query.includes('from tenants')));
  assert.ok(queries.some((query) => query.includes('from projects')));
  assert.ok(queries.some((query) => query.includes('from audit_log')));
  assert.ok(queries.some((query) => query.includes('drizzle.__drizzle_migrations')));
});
