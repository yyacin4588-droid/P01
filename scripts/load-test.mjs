#!/usr/bin/env node
/**
 * Dependency-free load test for the P01 API.
 *
 * Usage:
 *   LOAD_TEST_BASE_URL=https://staging.example.com \
 *   LOAD_TEST_TOKEN=p01_xxx_yyy \
 *   LOAD_TEST_TENANT_ID=<uuid> \
 *   LOAD_TEST_PROJECT_ID=<uuid> \
 *   node scripts/load-test.mjs
 *
 * Exit code 0 only when p95 <= LOAD_TEST_P95_MS and the error rate stays
 * within LOAD_TEST_MAX_ERROR_RATE. See docs/runbooks/load-test.md.
 */

const config = {
  baseUrl: required('LOAD_TEST_BASE_URL').replace(/\/+$/, ''),
  token: required('LOAD_TEST_TOKEN'),
  tenantId: required('LOAD_TEST_TENANT_ID'),
  projectId: required('LOAD_TEST_PROJECT_ID'),
  path: (process.env.LOAD_TEST_PATH ?? '/dashboard/quality').replace(/^\/?/, '/'),
  concurrency: positiveInt('LOAD_TEST_CONCURRENCY', 8),
  durationSeconds: positiveNumber('LOAD_TEST_DURATION_SECONDS', 30),
  warmupSeconds: positiveNumber('LOAD_TEST_WARMUP_SECONDS', 5),
  p95ThresholdMs: positiveNumber('LOAD_TEST_P95_MS', 500),
  maxErrorRate: nonNegativeNumber('LOAD_TEST_MAX_ERROR_RATE', 0.01),
  requestTimeoutMs: positiveNumber('LOAD_TEST_REQUEST_TIMEOUT_MS', 30_000),
};

const url = `${config.baseUrl}/api/v1/tenants/${config.tenantId}/projects/${config.projectId}${config.path}`;
const latencies = [];
const errors = [];
let completed = 0;
let authFailure = null;

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(2);
  }
  return value;
}

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) {
    console.error(`${name} must be a positive integer`);
    process.exit(2);
  }
  return value;
}

function positiveNumber(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    console.error(`${name} must be a positive number`);
    process.exit(2);
  }
  return value;
}

function nonNegativeNumber(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    console.error(`${name} must be a non-negative number`);
    process.exit(2);
  }
  return value;
}

function percentile(sorted, ratio) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1));
  return sorted[index];
}

function round(value) {
  return Math.round(value * 10) / 10;
}

async function requestOnce(record) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  const start = performance.now();
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const elapsed = performance.now() - start;
    if (record) {
      latencies.push(elapsed);
      completed += 1;
    }
    if (response.status === 401 || response.status === 403) {
      const body = await response.text();
      authFailure = `HTTP ${response.status}: ${body.slice(0, 300)}`;
      return false;
    }
    if (!response.ok && record) {
      const body = await response.text();
      errors.push(`HTTP ${response.status}: ${body.slice(0, 200)}`);
    }
    return true;
  } catch (error) {
    if (record) {
      completed += 1;
      const message = error instanceof Error ? error.message : String(error);
      errors.push(message);
    }
    return !authFailure;
  } finally {
    clearTimeout(timer);
  }
}

async function worker(deadline, warmupDeadline) {
  while (Date.now() < deadline) {
    if (authFailure) return;
    const record = Date.now() >= warmupDeadline;
    await requestOnce(record);
  }
}

async function main() {
  console.log('P01 load test');
  console.log(`  url         : ${url}`);
  console.log(`  concurrency : ${config.concurrency}`);
  console.log(`  duration    : ${config.durationSeconds}s (+ ${config.warmupSeconds}s warmup)`);
  console.log(`  p95 target  : ${config.p95ThresholdMs}ms`);
  console.log(`  max errors  : ${(config.maxErrorRate * 100).toFixed(2)}%`);

  const startedAt = Date.now();
  const warmupDeadline = startedAt + config.warmupSeconds * 1000;
  const deadline = warmupDeadline + config.durationSeconds * 1000;

  const workers = Array.from({ length: config.concurrency }, () =>
    worker(deadline, warmupDeadline),
  );
  await Promise.all(workers);

  if (authFailure) {
    console.error(`Authentication/authorization failed: ${authFailure}`);
    process.exit(1);
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  const elapsedSeconds = Math.max(
    0.001,
    (Date.now() - startedAt - config.warmupSeconds * 1000) / 1000,
  );
  const errorRate = completed === 0 ? 0 : errors.length / completed;
  const p50 = percentile(sorted, 0.5);
  const p95 = percentile(sorted, 0.95);
  const p99 = percentile(sorted, 0.99);
  const max = sorted.length === 0 ? 0 : sorted[sorted.length - 1];

  console.log('');
  console.log(
    `requests=${completed} errors=${errors.length} rps=${round(completed / elapsedSeconds)} ` +
      `p50=${round(p50)}ms p95=${round(p95)}ms p99=${round(p99)}ms max=${round(max)}ms`,
  );

  if (errors.length > 0) {
    const unique = [...new Set(errors)].slice(0, 5);
    console.log('sample errors:');
    for (const error of unique) console.log(`  - ${error}`);
  }

  let failed = false;
  if (p95 > config.p95ThresholdMs) {
    console.error(`FAIL: p95 ${round(p95)}ms exceeds ${config.p95ThresholdMs}ms`);
    failed = true;
  }
  if (errorRate > config.maxErrorRate) {
    console.error(
      `FAIL: error rate ${(errorRate * 100).toFixed(2)}% exceeds ${(config.maxErrorRate * 100).toFixed(2)}%`,
    );
    failed = true;
  }
  if (completed === 0) {
    console.error('FAIL: no requests completed');
    failed = true;
  }

  if (failed) process.exit(1);
  console.log('PASS');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exit(1);
});
