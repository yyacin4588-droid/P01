import { hash, Algorithm } from '@node-rs/argon2';
import { DEFAULT_CURRENCY, DEFAULT_LOCALE, DEFAULT_TIMEZONE, newId } from '@p01/shared';
import { eq, sql } from 'drizzle-orm';
import { Database } from '../database';
import { loadRootEnv, requireEnv } from '../env';
import { authAccounts, users } from '../schema';
import { listMembershipsForUser } from '../services/context';
import { createTenant } from '../services/tenants';

interface DemoAccount {
  readonly name: string;
  readonly email: string;
  readonly tenantName: string;
  readonly tenantSlug: string;
}

const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    name: 'Amine Alpha',
    email: 'admin.a@p01.test',
    tenantName: 'Alpha Construction',
    tenantSlug: 'alpha-construction',
  },
  {
    name: 'Sara Beta',
    email: 'admin.b@p01.test',
    tenantName: 'Beta Ingénierie',
    tenantSlug: 'beta-ingenierie',
  },
];

async function ensureUser(
  db: Database,
  account: DemoAccount,
  passwordHash: string,
): Promise<string> {
  const [existing] = await db.auth
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${account.email}`)
    .limit(1);

  let userId: string;
  if (existing) {
    userId = existing.id;
  } else {
    const [created] = await db.auth
      .insert(users)
      .values({
        name: account.name,
        email: account.email,
        emailVerified: true,
        locale: DEFAULT_LOCALE,
      })
      .returning({ id: users.id });
    if (!created) {
      throw new Error(`Failed to create demo user ${account.email}`);
    }
    userId = created.id;
  }

  const [credential] = await db.auth
    .select({ id: authAccounts.id })
    .from(authAccounts)
    .where(eq(authAccounts.userId, userId))
    .limit(1);

  if (!credential) {
    await db.auth.insert(authAccounts).values({
      id: newId(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: passwordHash,
    });
  }

  return userId;
}

async function main(): Promise<void> {
  loadRootEnv('development');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed cannot run in production');
  }
  if (process.env.SEED_DEV_DATA !== 'true') {
    process.stdout.write('Development seed skipped (SEED_DEV_DATA is not true).\n');
    return;
  }

  const password = requireEnv('DEV_SEED_PASSWORD');
  if (password.length < 12) {
    throw new Error('DEV_SEED_PASSWORD must be at least 12 characters');
  }

  const db = new Database({
    appDatabaseUrl: requireEnv('DATABASE_URL'),
    authDatabaseUrl: requireEnv('AUTH_DATABASE_URL'),
  });

  try {
    const passwordHash = await hash(password, {
      algorithm: Algorithm.Argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });

    for (const account of DEMO_ACCOUNTS) {
      const userId = await ensureUser(db, account, passwordHash);
      const memberships = await listMembershipsForUser(db, userId);
      const alreadyProvisioned = memberships.some(
        (membership) => membership.tenantSlug === account.tenantSlug,
      );
      if (alreadyProvisioned) {
        process.stdout.write(`Seed already present for ${account.email}\n`);
        continue;
      }

      await createTenant(db, {
        userId,
        name: account.tenantName,
        slug: account.tenantSlug,
        defaultLocale: DEFAULT_LOCALE,
        currency: DEFAULT_CURRENCY,
        timezone: DEFAULT_TIMEZONE,
      });
      process.stdout.write(`Created tenant ${account.tenantName} for ${account.email}\n`);
    }

    process.stdout.write(
      [
        'Development seed complete.',
        `Accounts: ${DEMO_ACCOUNTS.map((account) => account.email).join(', ')}`,
        'Passwords are read from DEV_SEED_PASSWORD.',
        '',
      ].join('\n'),
    );
  } finally {
    await db.close();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
