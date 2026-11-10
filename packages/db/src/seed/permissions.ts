import { PERMISSIONS } from '@p01/shared';
import type { Pool, PoolClient } from 'pg';

type Queryable = Pick<Pool | PoolClient, 'query'>;

export async function syncPermissions(executor: Queryable): Promise<number> {
  const keys = PERMISSIONS.map((permission) => permission.key);
  const domains = PERMISSIONS.map((permission) => permission.domain);
  const descriptions = PERMISSIONS.map((permission) => permission.description);

  await executor.query(
    `
      insert into public.permissions (id, key, domain, description)
      select app.uuid_v7(), key, domain, description
      from unnest($1::text[], $2::text[], $3::text[]) as source(key, domain, description)
      on conflict (key) do update
        set domain = excluded.domain,
            description = excluded.description
    `,
    [keys, domains, descriptions],
  );

  return PERMISSIONS.length;
}
