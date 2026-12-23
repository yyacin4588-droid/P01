import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

async function capture(page: Page, path: string): Promise<void> {
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path, fullPage: true });
}

test.describe('P6 reception, operations, library and API keys journey', () => {
  test('runs handover, maintenance, technical library and API key flows', async ({ page }) => {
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

    const suffix = uniqueCode('P6');
    const projectName = `P6 Project ${suffix}`;

    // ── Project ──────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(suffix);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P6 Client');
    await page.locator('#project-budget').fill('2500000');
    await projectDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'تنفيذ', exact: true }).click();
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard\/?$/, '');

    // ── Reception: acceptance ────────────────────────────────────────────────
    await page.goto(`${projectBase}/reception`);
    await expect(page.getByRole('heading', { level: 1, name: 'الاستلام والتسليم' })).toBeVisible();

    await page.getByRole('button', { name: 'استلام جديد' }).first().click();
    const acceptanceDialog = page.getByRole('dialog');
    await expect(acceptanceDialog.getByRole('heading', { name: 'استلام جديد' })).toBeVisible();
    await page.locator('#acceptance-reference').fill(`ACC-${suffix}`);
    await page.locator('#acceptance-title').fill(`Réception provisoire ${suffix}`);
    await acceptanceDialog.getByRole('combobox', { name: 'النوع' }).click();
    await page.getByRole('option', { name: 'نهائي', exact: true }).click();
    await acceptanceDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'ناجح', exact: true }).click();
    await page.locator('#acceptance-planned').fill('2026-11-20');
    await page
      .locator('#acceptance-participants')
      .fill("Ing. Amine | BET Alpha | Maître d'œuvre | amine@example.com");
    await acceptanceDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(acceptanceDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: `ACC-${suffix}` })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'نهائي', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'ناجح', exact: true })).toBeVisible();

    await capture(page, 'docs/screenshots/18-reception-acceptances.png');

    // ── Reception: warranty ──────────────────────────────────────────────────
    await page.getByRole('tab', { name: 'الضمانات' }).click();
    await page.getByRole('button', { name: 'ضمان جديد' }).first().click();
    const warrantyDialog = page.getByRole('dialog');
    await expect(warrantyDialog.getByRole('heading', { name: 'ضمان جديد' })).toBeVisible();
    await page.locator('#warranty-reference').fill(`WAR-${suffix}`);
    await page.locator('#warranty-title').fill(`Garantie parfait achèvement ${suffix}`);
    await page.locator('#warranty-start').fill('2026-11-01');
    await page.locator('#warranty-end').fill('2027-11-01');
    await warrantyDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(warrantyDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: `WAR-${suffix}` })).toBeVisible();
    await expect(page.getByText('سارٍ', { exact: true }).first()).toBeVisible();

    await capture(page, 'docs/screenshots/19-reception-warranties.png');

    // ── Reception: building passport ─────────────────────────────────────────
    await page.getByRole('tab', { name: 'جواز المبنى' }).click();
    const passportPanel = page.getByRole('tabpanel', { name: 'جواز المبنى' });
    await expect(passportPanel.getByText(projectName, { exact: true })).toBeVisible();
    await expect(passportPanel.getByText('المباني', { exact: true })).toBeVisible();
    const warrantiesSection = passportPanel.locator('section', {
      has: page.getByRole('heading', { name: 'الضمانات السارية' }),
    });
    await expect(
      warrantiesSection.locator('ul').first().getByText(`Garantie parfait achèvement ${suffix}`),
    ).toBeVisible();
    const acceptancesSection = passportPanel.locator('section', {
      has: page.getByRole('heading', { name: 'الاستلامات' }),
    });
    if ((await acceptancesSection.count()) > 0) {
      await expect(
        acceptancesSection.locator('ul').first().getByText(`Réception provisoire ${suffix}`),
      ).toBeVisible();
    } else {
      await expect(passportPanel.getByText(`Réception provisoire ${suffix}`).first()).toBeVisible();
    }
    await capture(page, 'docs/screenshots/20-reception-passport.png');

    // ── Operations: preventive maintenance ───────────────────────────────────
    await page.goto(`${projectBase}/operations`);
    await expect(page.getByRole('heading', { level: 1, name: 'الاستغلال والصيانة' })).toBeVisible();
    await page.getByRole('button', { name: 'تدخل جديد' }).first().click();
    const maintenanceDialog = page.getByRole('dialog');
    await expect(maintenanceDialog.getByRole('heading', { name: 'تدخل جديد' })).toBeVisible();
    await page.locator('#maintenance-reference').fill(`MNT-${suffix}`);
    await page.locator('#maintenance-title').fill(`Maintenance préventive ${suffix}`);
    await maintenanceDialog.getByRole('combobox', { name: 'النوع' }).click();
    await page.getByRole('option', { name: 'وقائية', exact: true }).click();
    await page.locator('#maintenance-scheduled').fill('2026-12-01');
    await page.locator('#maintenance-technician').fill('Technicien P6');
    await page.locator('#maintenance-cost').fill('1500');
    await maintenanceDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(maintenanceDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: `MNT-${suffix}` })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'وقائية', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Technicien P6', exact: true })).toBeVisible();
    await capture(page, 'docs/screenshots/21-operations-maintenance.png');

    // ── Technical library ────────────────────────────────────────────────────
    await page.goto(`${projectBase}/library`);
    await expect(page.getByRole('heading', { level: 1, name: 'المكتبة التقنية' })).toBeVisible();
    await page.getByRole('button', { name: 'مورد جديد' }).first().click();
    const libraryDialog = page.getByRole('dialog');
    await expect(libraryDialog.getByRole('heading', { name: 'مورد جديد' })).toBeVisible();
    await page.locator('#library-title').fill(`Guide béton ${suffix}`);
    await page.locator('#library-reference').fill(`LIB-${suffix}`);
    await page.locator('#library-issuer').fill('DTR Maroc');
    await page.locator('#library-url').fill(`https://example.com/${suffix.toLowerCase()}`);
    await page.locator('#library-tags').fill('béton, structure');
    await libraryDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(libraryDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: `LIB-${suffix}` })).toBeVisible();
    await expect(page.locator('tbody tr', { hasText: `Guide béton ${suffix}` })).toBeVisible();
    await capture(page, 'docs/screenshots/22-technical-library.png');

    // ── API keys ─────────────────────────────────────────────────────────────
    await page.goto(`${projectBase}/settings`);
    await expect(page.getByRole('heading', { level: 1, name: 'إعدادات المشروع' })).toBeVisible();
    await expect(page.getByText('مفاتيح API', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'إنشاء مفتاح' }).click();
    const apiKeyDialog = page.getByRole('dialog');
    await expect(apiKeyDialog.getByRole('heading', { name: 'إنشاء مفتاح API' })).toBeVisible();
    const apiKeyName = `Integration ${suffix}`;
    await page.locator('#api-key-name').fill(apiKeyName);
    await page.locator('#api-key-scopes').fill('project:read, document:read');
    await page.locator('#api-key-expires').fill('2027-12-31');
    await apiKeyDialog.getByRole('button', { name: 'إنشاء', exact: true }).click();

    const tokenDialog = page.getByRole('dialog');
    await expect(tokenDialog.getByRole('heading', { name: 'انسخ مفتاح API الآن' })).toBeVisible();
    await expect(tokenDialog.locator('code')).toHaveText(/^p01_[0-9a-f]{12}_/);
    await tokenDialog.getByRole('button', { name: 'إغلاق', exact: true }).first().click();
    await expect(tokenDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: apiKeyName, exact: true })).toBeVisible();
    await expect(
      page
        .getByRole('row', { name: new RegExp(apiKeyName) })
        .getByText('project:read', { exact: true }),
    ).toBeVisible();

    await capture(page, 'docs/screenshots/23-api-keys.png');

    // ── Revoke the key and show it in the revoked list ───────────────────────
    await page
      .getByRole('row', { name: new RegExp(apiKeyName) })
      .getByRole('button', { name: 'إبطال' })
      .click();
    const revokeDialog = page.getByRole('dialog');
    await expect(revokeDialog.getByRole('heading', { name: 'إبطال مفتاح API' })).toBeVisible();
    await revokeDialog.getByRole('button', { name: 'إبطال', exact: true }).click();
    await expect(revokeDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: apiKeyName, exact: true })).toBeHidden();

    await page.getByRole('button', { name: 'إظهار الملغاة' }).click();
    await expect(page.getByRole('cell', { name: apiKeyName, exact: true })).toBeVisible();
    await expect(
      page.getByRole('row', { name: new RegExp(apiKeyName) }).getByText('ملغى', { exact: true }),
    ).toBeVisible();
  });
});
