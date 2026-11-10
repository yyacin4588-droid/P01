import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  databaseNameFromUrl,
  loadRootEnv,
  repositoryRoot,
  requireEnv,
  targetDatabaseUrl,
} from '../src/env';

describe('environment helpers', () => {
  it('resolves the repository root from the package directory', () => {
    expect(repositoryRoot()).toBe(resolve(process.cwd(), '../..'));
  });

  it('requires environment variables to be present', () => {
    const name = 'P01_ENV_HELPER_TEST_VALUE';
    const previous = process.env[name];
    delete process.env[name];

    try {
      expect(() => requireEnv(name)).toThrow(`Missing required environment variable: ${name}`);
      process.env[name] = 'configured';
      expect(requireEnv(name)).toBe('configured');
    } finally {
      if (previous === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = previous;
      }
    }
  });

  it('extracts the database name from a connection URL', () => {
    expect(databaseNameFromUrl('postgres://user:secret@localhost:5432/p01_dev')).toBe('p01_dev');
    expect(() => databaseNameFromUrl('postgres://user:secret@localhost:5432/')).toThrow(
      'Database URL does not include a database name',
    );
  });

  it('derives a target database URL from the administrative connection', () => {
    expect(targetDatabaseUrl('postgres://postgres:secret@localhost:5432/postgres', 'p01_dev')).toBe(
      'postgres://postgres:secret@localhost:5432/p01_dev',
    );
    expect(() =>
      targetDatabaseUrl('postgres://postgres:secret@localhost:5432/postgres', ''),
    ).toThrow('Database name is required');
  });

  it('loads root environment files without overriding existing values', () => {
    const name = 'P01_ENV_LOAD_TEST';
    const previous = process.env[name];
    process.env[name] = 'preserved';

    try {
      expect(() => loadRootEnv('test')).not.toThrow();
      expect(() => loadRootEnv('development')).not.toThrow();
      expect(process.env[name]).toBe('preserved');
    } finally {
      if (previous === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = previous;
      }
    }
  });
});
