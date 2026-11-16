import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

const REPORT_CONTENT = [
  'Rapport de controle du beton',
  'Le dosage du beton pour la dalle du niveau 2 est de 350 kg par metre cube.',
  'La resistance attendue est C25/30 et le controle a ete realise le 10 novembre 2026.',
  'Les resultats des eprouvettes sont conformes aux exigences du marche.',
].join('\n');

function projectBaseFrom(page: Page): string {
  return new URL(page.url()).pathname.replace(/\/dashboard$/, '');
}

test.describe('P5 assistant, RAG and MCP journey', () => {
  test('indexes a document and answers French and Arabic questions with citations', async ({
    page,
  }) => {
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

    const suffix = uniqueCode('P5');
    const projectName = `P5 Project ${suffix}`;
    const projectCode = suffix;

    // ── Isolated project ─────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(projectCode);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P5 Client');
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = projectBaseFrom(page);

    // ── A snag the assistant can cite for the Arabic question ────────────────
    const snagReference = `SNG-${suffix}`;
    const snagTitle = `P5 reserve ${suffix}`;
    await page.goto(`${projectBase}/observations`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'الملاحظات والتحفظات' }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'التحفظات' }).click();
    await page.getByRole('button', { name: 'تحفظة جديدة' }).first().click();
    const snagDialog = page.getByRole('dialog');
    await page.locator('#snag-reference').fill(snagReference);
    await page.locator('#snag-title').fill(snagTitle);
    await page.locator('#snag-description').fill('Fissure active sur le voile du niveau 2.');
    await snagDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(snagDialog).toBeHidden();

    // ── A clean text document to index ───────────────────────────────────────
    const documentCode = `RPT-${suffix}`;
    const documentTitle = `P5 report ${suffix}`;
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
      name: 'p5-report.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(REPORT_CONTENT),
    });
    await page.locator('#document-version-revision').fill('A');
    await documentDetail.getByRole('button', { name: 'رفع الإصدار' }).click();
    await expect(documentDetail.getByText('قيد المراجعة', { exact: true })).toBeVisible();
    await documentDetail.getByRole('button', { name: 'إغلاق' }).click();
    await expect(documentDetail).toBeHidden();

    // ── Index the document from the knowledge base ───────────────────────────
    await page.goto(`${projectBase}/assistant`);
    await expect(page.getByRole('heading', { level: 1, name: 'المساعد الذكي' })).toBeVisible();
    await page.getByRole('tab', { name: 'قاعدة المعارف' }).click();
    await page.locator('#assistant-document-search').fill(documentCode);
    await page.getByRole('combobox', { name: 'الوثيقة' }).click();
    await page.getByRole('option', { name: `${documentCode} — ${documentTitle}` }).click();
    await page.getByRole('button', { name: 'فهرسة الوثيقة' }).click();
    await expect(page.getByText('جاهزة', { exact: true })).toBeVisible({ timeout: 30_000 });

    // ── Grounded French question with a document citation ────────────────────
    await page.getByRole('tab', { name: 'المساعد' }).click();
    const composer = page.getByRole('textbox', { name: 'اطرح سؤالًا عن المشروع…' });
    await composer.fill('Quel est le dosage du beton pour la dalle ?');
    await page.getByRole('button', { name: 'إرسال السؤال' }).click();
    await expect(page.getByText('350 kg par metre cube').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('المصادر', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(documentTitle, { exact: true }).first()).toBeVisible();

    // ── Arabic question answered from project snags with tool citations ──────
    await composer.fill('ما هي التحفظات المفتوحة في المشروع؟');
    await page.getByRole('button', { name: 'إرسال السؤال' }).click();
    await expect(page.getByText(snagReference).first()).toBeVisible({ timeout: 30_000 });

    // ── MCP tool discovery stays read-only and project scoped ────────────────
    await page.getByRole('tab', { name: 'أدوات MCP' }).click();
    await expect(page.getByText('search_documents', { exact: true })).toBeVisible();
    await expect(page.getByText('get_kpis', { exact: true })).toBeVisible();
    await expect(page.getByText('list_snags', { exact: true })).toBeVisible();
    await expect(page.getByText('list_tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('list_recommendations', { exact: true })).toBeVisible();
  });
});
