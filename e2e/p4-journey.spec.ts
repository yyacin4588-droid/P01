import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { signIn, uniqueCode } from './support/auth';

const ifcFixture = resolve('packages/bim/test/fixtures/minimal.ifc');

test.describe('P4 BIM, 4D and digital twin journey', () => {
  test('imports IFC models, detects clashes, creates a snag and exposes QTO', async ({ page }) => {
    test.setTimeout(300_000);
    await page.addInitScript(() => {
      const inject = () => {
        const style = document.createElement('style');
        style.textContent = '[data-sonner-toaster]{pointer-events:none !important;}';
        (document.head ?? document.documentElement).appendChild(style);
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', inject);
      } else {
        inject();
      }
    });
    await signIn(page);

    const suffix = uniqueCode('P4');
    const projectName = `P4 Project ${suffix}`;

    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(suffix);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P4 Client');
    await page.locator('#project-budget').fill('1000000');
    await projectDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'تنفيذ', exact: true }).click();
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard\/?$/, '');

    await page.goto(`${projectBase}/bim`);
    await expect(page.getByRole('heading', { level: 1, name: 'BIM والتوأم الرقمي' })).toBeVisible();

    // ── Import two IFC models ────────────────────────────────────────────────
    const architectureName = `Architecture ${suffix}`;
    const structureName = `Structure ${suffix}`;

    await page.getByRole('tab', { name: 'النماذج' }).click();
    await expect(page.getByText('لا توجد نماذج', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'استيراد نموذج IFC' }).first().click();
    const architectureDialog = page.getByRole('dialog');
    await expect(
      architectureDialog.getByRole('heading', { name: 'استيراد نموذج IFC' }),
    ).toBeVisible();
    await page.locator('#bim-model-name').fill(architectureName);
    await page.locator('#bim-model-file').setInputFiles(ifcFixture);
    await architectureDialog.getByRole('button', { name: 'استيراد نموذج IFC' }).click();
    await expect(architectureDialog).toBeHidden();
    await expect(page.getByText(architectureName, { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'استيراد نموذج IFC' }).first().click();
    const structureDialog = page.getByRole('dialog');
    await page.locator('#bim-model-name').fill(structureName);
    await page.locator('#bim-model-file').setInputFiles(ifcFixture);
    await structureDialog.getByRole('combobox', { name: 'التخصص' }).click();
    await page.getByRole('option', { name: 'هيكلي', exact: true }).click();
    await structureDialog.getByRole('button', { name: 'استيراد نموذج IFC' }).click();
    await expect(structureDialog).toBeHidden();
    await expect(page.getByText(structureName, { exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'جاهز', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: 'IFC4', exact: true }).first()).toBeVisible();

    await page.screenshot({
      path: 'docs/screenshots/09-bim-models.png',
      fullPage: true,
    });

    // ── Detect a cross-discipline clash and turn it into a snag ──────────────
    await page.getByRole('tab', { name: 'التصادمات' }).click();
    await expect(page.getByText('لا توجد تصادمات', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'كشف التصادمات' }).first().click();
    const detectDialog = page.getByRole('dialog');
    await expect(detectDialog.getByRole('heading', { name: 'كشف التصادمات' })).toBeVisible();
    await detectDialog.getByRole('button', { name: 'كشف التصادمات' }).click();
    await expect(detectDialog).toBeHidden();

    await expect(page.getByText('IFCWALL', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('حرج', { exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'تحديث الحالة' })).toContainText('مفتوح');

    await page.getByRole('button', { name: 'إنشاء تحفظة' }).first().click();
    const snagDialog = page.getByRole('dialog');
    await expect(snagDialog.getByRole('heading', { name: 'إنشاء تحفظة من تصادم' })).toBeVisible();
    await page.locator('#bim-snag-reference').fill(`P4-${suffix}-SNAG`);
    await page.locator('#bim-snag-title').fill(`Clash ${suffix}`);
    await snagDialog.getByRole('button', { name: 'إنشاء تحفظة' }).click();
    await expect(snagDialog).toBeHidden();
    await expect(
      page
        .getByRole('tabpanel', { name: 'التصادمات' })
        .getByText('تم إنشاء التحفظة', { exact: true }),
    ).toBeVisible();

    await page.screenshot({
      path: 'docs/screenshots/10-bim-clashes.png',
      fullPage: true,
    });

    // ── Overview KPI cards and the 3D viewer ─────────────────────────────────
    await page.getByRole('tab', { name: 'نظرة عامة' }).click();
    await expect(page.getByText('مؤشر التوأم الرقمي', { exact: true })).toBeVisible();
    await expect(page.getByText('النماذج الجاهزة', { exact: true })).toBeVisible();
    await page.screenshot({
      path: 'docs/screenshots/11-bim-overview.png',
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'العارض ثلاثي الأبعاد' }).click();
    await expect(page.getByLabel('النموذج')).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Notifications alt+T' })
        .getByText('تم إنشاء التحفظة', { exact: true }),
    ).toBeHidden({ timeout: 20_000 });
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('دليل الألوان', { exact: true })).toBeVisible();
    await expect(page.getByText('جارٍ تحميل النموذج…', { exact: true })).toBeHidden({
      timeout: 60_000,
    });
    await expect(page.getByText('تعذر تحميل النموذج', { exact: true })).toBeHidden();
    await page.screenshot({
      path: 'docs/screenshots/12-bim-viewer.png',
      fullPage: true,
    });

    // ── Planned vs actual comparison ─────────────────────────────────────────
    await page.getByRole('tab', { name: 'المقارنة' }).click();
    await expect(page.getByRole('heading', { name: 'مقارنة المخطط بالمنفذ' })).toBeVisible();
    await expect(page.getByText('التقدم المخطط', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('التقدم المنفذ', { exact: true }).first()).toBeVisible();
    await expect(page.locator('#bim-comparison-date')).toBeVisible();
    await expect(page.locator('#bim-comparison-tolerance')).toHaveValue('5');
    await expect(page.getByText('دليل الألوان', { exact: true })).toBeVisible();
    const comparisonCanvas = page.locator('canvas').last();
    await expect(comparisonCanvas).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('جارٍ تحميل النموذج…', { exact: true })).toBeHidden({
      timeout: 60_000,
    });
    await expect(page.getByText('تعذر تحميل النموذج', { exact: true })).toBeHidden();
    await page.screenshot({
      path: 'docs/screenshots/13-bim-comparison.png',
      fullPage: true,
    });

    // ── QTO summary ──────────────────────────────────────────────────────────
    await page.getByRole('tab', { name: 'الكميات' }).click();
    await expect(page.getByText('إجمالي العناصر', { exact: true })).toBeVisible();
    await expect(page.getByText('الإجماليات', { exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Volume', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '1.2', exact: true })).toBeVisible();

    // ── Point cloud import ───────────────────────────────────────────────────
    await page.getByRole('tab', { name: 'السحابات النقطية' }).click();
    await expect(page.getByText('لا توجد سحابات نقطية', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'استيراد سحابة نقطية' }).first().click();
    const cloudDialog = page.getByRole('dialog');
    await page.locator('#bim-cloud-name').fill(`Topographic ${suffix}`);
    await page.locator('#bim-cloud-file').setInputFiles({
      name: 'scan.xyz',
      mimeType: 'text/plain',
      buffer: Buffer.from('0 0 0\n1 2 3\n-1 0 2\n', 'utf8'),
    });
    await cloudDialog.getByRole('button', { name: 'استيراد سحابة نقطية' }).click();
    await expect(cloudDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: '3', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'xyz', exact: true })).toBeVisible();
  });
});
