import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RTO_TARGET_MS = 4 * 60 * 60 * 1000;
const DEFAULT_STANZA = 'p01';
const DEFAULT_DATABASE = 'p01';
const DEFAULT_PORT = 55432;
const READY_ATTEMPTS = 60;
const READY_INTERVAL_SECONDS = 2;

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/**
 * Build the ordered Docker/pgBackRest command plan for a staging restore drill.
 * Pure so dry-run output and tests can inspect it without touching Docker.
 */
export function buildRestorePlan(options) {
  const {
    stamp,
    stanza,
    configPath,
    logDir,
    volume,
    container,
    database,
    port,
    postgresImage,
    backupImage,
    targetTime,
    keepVolume,
  } = options;

  const restoreArgs = [
    'run',
    '--rm',
    '-v',
    `${volume}:/var/lib/postgresql`,
    '-v',
    `${dirname(configPath)}:/etc/pgbackrest:ro`,
    '-v',
    `${logDir}:/var/log/pgbackrest`,
    '-e',
    `PGBACKREST_STANZA=${stanza}`,
    backupImage,
    'pgbackrest',
    `--stanza=${stanza}`,
  ];

  if (targetTime && targetTime !== 'latest') {
    restoreArgs.push('--type=time', `--target=${targetTime}`, '--target-action=promote');
  } else {
    restoreArgs.push('--type=immediate');
  }
  restoreArgs.push('--delta', 'restore');

  const startArgs = [
    'run',
    '-d',
    '--name',
    container,
    '-e',
    'POSTGRES_PASSWORD',
    '-e',
    'PGDATA=/var/lib/postgresql/18/docker',
    '-v',
    `${volume}:/var/lib/postgresql`,
    '-p',
    `${port}:5432`,
    postgresImage,
  ];

  const smokeSql = [
    'select count(*) from tenants;',
    'select count(*) from projects;',
    'select tenant_id, created_at, action from audit_log order by created_at desc limit 5;',
    'select count(*) from drizzle.__drizzle_migrations;',
  ];

  const steps = [
    {
      name: 'info',
      description: 'Verify backup repository before restoring',
      command: 'docker',
      args: [
        'run',
        '--rm',
        '-v',
        `${dirname(configPath)}:/etc/pgbackrest:ro`,
        '-v',
        `${logDir}:/var/log/pgbackrest`,
        '-e',
        `PGBACKREST_STANZA=${stanza}`,
        backupImage,
        'pgbackrest',
        `--stanza=${stanza}`,
        'info',
      ],
    },
    {
      name: 'create-volume',
      description: 'Create a fresh volume for the restored cluster',
      command: 'docker',
      args: ['volume', 'create', volume],
    },
    {
      name: 'restore',
      description: `Restore stanza ${stanza} to ${targetTime || 'latest'}`,
      command: 'docker',
      args: restoreArgs,
    },
    {
      name: 'start-postgres',
      description: 'Start a temporary PostgreSQL from the restored volume',
      command: 'docker',
      args: startArgs,
      usesPostgresPassword: true,
    },
    {
      name: 'wait-ready',
      description: 'Wait until the restored database accepts connections',
      command: 'docker',
      args: ['exec', container, 'pg_isready', '-U', 'postgres', '-d', database],
      retry: { attempts: READY_ATTEMPTS, intervalSeconds: READY_INTERVAL_SECONDS },
    },
    ...smokeSql.map((sql, index) => ({
      name: `smoke-${index + 1}`,
      description: 'Post-restore smoke query',
      command: 'docker',
      args: ['exec', container, 'psql', '-U', 'postgres', '-d', database, '-Atc', sql],
    })),
  ];

  if (!keepVolume) {
    steps.push({
      name: 'cleanup',
      description: 'Remove the temporary container and restored volume',
      command: 'docker',
      args: ['rm', '-f', container],
      followUpArgs: ['volume', 'rm', volume],
    });
  }

  return { stamp, volume, container, logDir, steps };
}

function readOptions() {
  const configPath = resolve(process.env.PGBACKREST_CONF ?? 'infra/backup/pgbackrest.conf');
  const stamp = process.env.RESTORE_STAMP ?? timestamp();
  return {
    stamp,
    stanza: process.env.PGBACKREST_STANZA ?? DEFAULT_STANZA,
    configPath,
    logDir: resolve(process.env.RESTORE_LOG_DIR ?? resolve(tmpdir(), `p01-restore-logs-${stamp}`)),
    volume: process.env.RESTORE_VOLUME ?? `p01-restore-${stamp}`,
    container: process.env.RESTORE_CONTAINER ?? `p01-restore-${stamp}`,
    database: process.env.RESTORE_DB_NAME ?? DEFAULT_DATABASE,
    port: Number(process.env.RESTORE_PORT ?? DEFAULT_PORT),
    postgresImage: process.env.POSTGRES_IMAGE ?? 'postgres:18',
    backupImage: process.env.PGBACKREST_IMAGE ?? 'pgbackrest/pgbackrest:2.54.2',
    targetTime: process.env.RESTORE_TARGET_TIME ?? 'latest',
    keepVolume: process.argv.includes('--keep-volume'),
  };
}

function runStep(step, env) {
  const result = spawnSync(step.command, step.args, { encoding: 'utf8', env });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(
      `${step.name} failed (${result.status}):\n${result.stderr || result.stdout || ''}`,
    );
  }
  return result.stdout.trim();
}

function runWithRetry(step, env) {
  const { attempts, intervalSeconds } = step.retry;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const ready = spawnSync(step.command, step.args, { stdio: 'ignore', env });
    if (!ready.error && ready.status === 0) {
      return;
    }
    if (attempt === attempts) {
      throw new Error(`${step.name} did not become ready after ${attempts} attempts`);
    }
    execFileSync('sleep', [String(intervalSeconds)]);
  }
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const options = readOptions();
  const plan = buildRestorePlan(options);

  if (dryRun) {
    process.stdout.write(
      `${JSON.stringify(
        {
          dryRun: true,
          targetTime: options.targetTime,
          reportPath: process.env.RESTORE_REPORT ?? null,
          commands: plan.steps.map((step) => ({
            name: step.name,
            command: step.command,
            args: step.args,
            followUpArgs: step.followUpArgs,
          })),
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (!existsSync(options.configPath)) {
    throw new Error(
      `Missing pgBackRest config at ${options.configPath}. Copy infra/backup/pgbackrest.conf.example and fill the secrets.`,
    );
  }
  if (!process.env.POSTGRES_PASSWORD) {
    throw new Error('POSTGRES_PASSWORD must be provided for the temporary restored database.');
  }
  if (!Number.isInteger(options.port) || options.port <= 0 || options.port > 65535) {
    throw new Error(`Invalid RESTORE_PORT: ${process.env.RESTORE_PORT}`);
  }

  mkdirSync(options.logDir, { recursive: true });
  const reportPath = resolve(
    process.env.RESTORE_REPORT ?? resolve('docs/runbooks', `restore-drill-${plan.stamp}.json`),
  );
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const results = [];
  let ok = false;
  let failure = null;
  const env = { ...process.env };

  try {
    for (const step of plan.steps) {
      if (step.retry) {
        runWithRetry(step, env);
        results.push({ name: step.name, ok: true });
        continue;
      }
      const output = runStep(step, env);
      if (step.name === 'cleanup' && step.followUpArgs) {
        runStep({ ...step, name: 'cleanup-volume', args: step.followUpArgs }, env);
      }
      results.push({ name: step.name, ok: true, output: output ? output.slice(0, 4000) : null });
    }
    ok = true;
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${failure}\n`);
  } finally {
    const finishedAt = new Date().toISOString();
    const elapsedMs = Date.now() - startedMs;
    const report = {
      ok,
      failure,
      startedAt,
      finishedAt,
      elapsedMs,
      rtoTargetMs: RTO_TARGET_MS,
      withinRto: elapsedMs <= RTO_TARGET_MS,
      targetTime: options.targetTime,
      stanza: options.stanza,
      database: options.database,
      port: options.port,
      configFile: basename(options.configPath),
      steps: results,
    };
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`Restore drill report: ${reportPath}\n`);
  }

  if (!ok) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
