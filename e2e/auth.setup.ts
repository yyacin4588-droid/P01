import { test as setup } from '@playwright/test';
import { signIn } from './support/auth';
import { E2E_AUTH_FILE } from './support/paths';

setup('authenticate demo user', async ({ page, context }) => {
  await signIn(page);
  await context.storageState({ path: E2E_AUTH_FILE });
});
