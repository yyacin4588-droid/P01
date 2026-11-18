import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoSeriousViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(blocking, `${label}: ${JSON.stringify(blocking, null, 2)}`).toEqual([]);
}

async function openFirstProject(page: Page): Promise<string> {
  const projectLink = page.locator('tbody a[href*="/p/"]').first();
  await expect(projectLink).toBeVisible();
  const projectName = (await projectLink.textContent())?.trim() ?? '';
  await projectLink.click();
  await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
  await expect(page.getByText('التقدم الفيزيائي')).toBeVisible();
  return new URL(page.url()).pathname.replace(/\/dashboard$/, '');
}

test.describe('Internal accessibility', () => {
  test('project list, dashboard and structure have no serious axe violations', async ({ page }) => {
    await signIn(page);

    await expectNoSeriousViolations(page, 'projects list');

    const projectBase = await openFirstProject(page);
    await expectNoSeriousViolations(page, 'project dashboard');

    await page.goto(`${projectBase}/structure`);
    await expect(page.getByRole('heading', { level: 1, name: 'هيكل المشروع' })).toBeVisible();
    await expectNoSeriousViolations(page, 'project structure');

    await page.goto(`${projectBase}/documents`);
    await expect(page.getByRole('heading', { level: 1, name: 'الوثائق والأرشفة' })).toBeVisible();
    await expectNoSeriousViolations(page, 'project documents');
  });

  test('dark theme keeps the same pages free of serious axe violations', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('p01-theme', 'dark');
    });
    await signIn(page);
    await expect(page.locator('html')).toHaveClass(/dark/);

    await expectNoSeriousViolations(page, 'projects list (dark)');

    const projectBase = await openFirstProject(page);
    await expectNoSeriousViolations(page, 'project dashboard (dark)');

    await page.goto(`${projectBase}/structure`);
    await expect(page.getByRole('heading', { level: 1, name: 'هيكل المشروع' })).toBeVisible();
    await expectNoSeriousViolations(page, 'project structure (dark)');
  });
});
