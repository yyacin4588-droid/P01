import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

const REPORT_CONTENT = [
  'Rapport de contrôle béton',
  'Le dosage du béton pour la dalle du niveau 2 est de 350 kg par mètre cube.',
  'La résistance attendue est C25/30 et le contrôle a été réalisé le 10 novembre 2026.',
  'Les résultats des éprouvettes sont conformes aux exigences du marché.',
].join('\n');

async function capture(page: Page, path: string): Promise<void> {
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path, fullPage: true });
}

test.describe('P5 assistant screenshots', () => {
  test('captures the assistant, knowledge base, MCP and WhatsApp tabs', async ({ page }) => {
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

    const suffix = uniqueCode('P5S');
    const projectName = `P5 Screenshots ${suffix}`;
    const taskReference = `TSK-${suffix}`;
    const taskTitle = `Valider le plan de coffrage indice C ${suffix}`;
    const documentCode = `RPT-${suffix}`;
    const documentTitle = `Rapport de contrôle béton — ${suffix}`;

    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(suffix);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P5 Screenshots Client');
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard$/, '');

    // Overdue task to generate a real AI recommendation.
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await page.goto(`${projectBase}/meetings`);
    await expect(page.getByRole('heading', { level: 1, name: 'الاجتماعات والمهام' })).toBeVisible();
    await page.getByRole('tab', { name: 'المهام', exact: true }).click();
    await page.getByRole('button', { name: 'مهمة جديدة' }).first().click();
    const taskDialog = page.getByRole('dialog');
    await expect(taskDialog.getByRole('heading', { name: 'إنشاء مهمة' })).toBeVisible();
    await page.locator('#task-reference').fill(taskReference);
    await page.locator('#task-title').fill(taskTitle);
    await page.locator('#task-due-date').fill(yesterday);
    await taskDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(taskDialog).toBeHidden();

    // A text report the assistant can index and cite.
    await page.goto(`${projectBase}/documents`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'الوثائق والأرشفة GED' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'وثيقة جديدة' }).first().click();
    const documentDialog = page.getByRole('dialog');
    await page.locator('#document-code').fill(documentCode);
    await page.locator('#document-title').fill(documentTitle);
    await documentDialog.getByRole('combobox', { name: 'النوع' }).click();
    await page.getByRole('option', { name: 'تقرير', exact: true }).click();
    await documentDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(documentDialog).toBeHidden();

    await page.getByRole('button', { name: documentTitle }).click();
    const documentDetail = page.getByRole('dialog');
    await expect(documentDetail.getByRole('heading', { name: documentTitle })).toBeVisible();
    await page.locator('#document-version-file').setInputFiles({
      name: 'p5-screenshot-report.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(REPORT_CONTENT),
    });
    await page.locator('#document-version-revision').fill('A');
    await documentDetail.getByRole('button', { name: 'رفع الإصدار' }).click();
    await expect(documentDetail.getByText('قيد المراجعة', { exact: true })).toBeVisible();
    await documentDetail.getByRole('button', { name: 'إغلاق' }).click();
    await expect(documentDetail).toBeHidden();

    // Index the new document for grounded chat citations.
    await page.goto(`${projectBase}/assistant`);
    await expect(page.getByRole('heading', { level: 1, name: 'المساعد الذكي' })).toBeVisible();
    await page.getByRole('tab', { name: 'قاعدة المعارف' }).click();
    await page.locator('#assistant-document-search').fill(documentCode);
    await page.getByRole('combobox', { name: 'الوثيقة' }).click();
    await page.getByRole('option', { name: `${documentCode} — ${documentTitle}` }).click();
    await page.getByRole('button', { name: 'فهرسة الوثيقة' }).click();
    await expect(page.getByText('جاهزة', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(documentTitle).first()).toBeVisible();
    await capture(page, 'docs/screenshots/15-assistant-documents.png');

    // Overview: generate and display the recommendation from the overdue task.
    await page.getByRole('tab', { name: 'نظرة عامة' }).click();
    await page.getByRole('button', { name: 'توليد التوصيات' }).first().click();
    await expect(page.getByText(`Task overdue: ${taskReference}`, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(taskTitle).first()).toBeVisible();
    await capture(page, 'docs/screenshots/13-assistant-overview.png');

    // Grounded chat with document citations.
    await page.getByRole('tab', { name: 'المساعد', exact: true }).click();
    const composer = page.getByRole('textbox', { name: 'اطرح سؤالًا عن المشروع…' });
    await composer.fill('Quel est le dosage du beton pour la dalle ?');
    await page.getByRole('button', { name: 'إرسال السؤال' }).click();
    await expect(page.getByText('350 kg par mètre cube').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('المصادر', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(documentTitle, { exact: true }).first()).toBeVisible();
    await capture(page, 'docs/screenshots/14-assistant-chat.png');

    // Read-only MCP tool discovery.
    await page.getByRole('tab', { name: 'أدوات MCP' }).click();
    await expect(page.getByText('search_documents', { exact: true })).toBeVisible();
    await capture(page, 'docs/screenshots/16-assistant-mcp.png');

    // Real persisted WhatsApp Business configuration (test-only credentials).
    await page.getByRole('tab', { name: 'WhatsApp' }).click();
    await expect(page.getByText('إعداد WhatsApp Business')).toBeVisible();
    await page.locator('#wa-phone-number-id').fill(`e2e-phone-${suffix}`);
    await page.locator('#wa-business-account-id').fill(`e2e-waba-${suffix}`);
    await page.locator('#wa-display-phone').fill('+212600000000');
    await page.locator('#wa-template-namespace').fill('e2e-templates');
    await page.locator('#wa-access-token').fill(`E2E_TEST_TOKEN_${suffix}`);
    await page.getByRole('button', { name: 'حفظ الإعداد' }).click();
    await expect(page.getByText('الرمز محفوظ', { exact: true })).toBeVisible({ timeout: 15_000 });
    await capture(page, 'docs/screenshots/17-assistant-whatsapp.png');
  });
});
