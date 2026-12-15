import { createHmac } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'admin.a@p01.test';
const PASSWORD = process.env.E2E_PASSWORD ?? 'P01-Dev-Seed-Password-2026!';
const TOTP_SECRET = process.env.E2E_TOTP_SECRET ?? '';

function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index === -1) {
      continue;
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function totp(secret: string, at: number = Date.now()): string {
  const counter = Math.floor(at / 30_000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return (binary % 1_000_000).toString().padStart(6, '0');
}

const API_URL = (process.env.E2E_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export async function signIn(page: Page): Promise<void> {
  // Reuse the authenticated browser state created by the Playwright setup
  // project so repeated journeys do not all hit the sign-in rate limit.
  const session = await page.request.get(`${API_URL}/api/v1/me`);
  if (session.ok()) {
    await page.goto('/ar');
    await page.waitForURL(/\/t\/[^/]+\/projects/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'المشاريع' })).toBeVisible();
    return;
  }

  await page.goto('/ar/sign-in');
  await page.getByLabel('البريد الإلكتروني').fill(EMAIL);
  await page.getByLabel('كلمة المرور').fill(PASSWORD);
  await page.getByRole('button', { name: 'دخول' }).click();

  await page.waitForURL(/two-factor|account\/security|\/t\/[^/]+\/projects/, {
    timeout: 30_000,
  });

  if (page.url().includes('/two-factor')) {
    if (!TOTP_SECRET) {
      throw new Error(
        'This account has TOTP enabled. Set E2E_TOTP_SECRET to the base32 secret to run the suite.',
      );
    }
    await page.getByLabel('رمز التحقق').fill(totp(TOTP_SECRET));
    await page.getByRole('button', { name: 'تحقق' }).click();
    await page.waitForURL(/account\/security|\/t\/[^/]+\/projects/, { timeout: 30_000 });
  }

  if (page.url().includes('/account/security')) {
    throw new Error(
      'The E2E account must already have TOTP enrolled (its role requires MFA). Enroll it once before running the suite.',
    );
  }

  await expect(page.getByRole('heading', { level: 1, name: 'المشاريع' })).toBeVisible();
}

export function uniqueCode(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}
