import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Public accessibility', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('landing page has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/ar');
    await expect(
      page.getByRole('heading', { level: 1, name: /من أول مخطط.*تسليم المشروع/ }),
    ).toBeVisible();
    await page.getByRole('tab', { name: /التخطيط/ }).click();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );

    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  });

  test('sign-up page has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/ar/sign-up');
    await expect(page.getByRole('heading', { level: 1, name: 'إنشاء حساب' })).toBeVisible();
    await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
    await expect(page.locator('#name')).toHaveAttribute('aria-invalid', 'true');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );

    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  });

  test('sign-in page has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/ar/sign-in');
    await expect(page.getByRole('heading', { level: 1, name: 'تسجيل الدخول' })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );

    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  });
});
