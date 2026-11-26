import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';

const PROJECT_BASE = '/ar/t/alpha-construction/p/01a1d175-2066-7723-8af7-7318cec426e8';

test.describe('P5 assistant screenshots', () => {
  test('captures the assistant, knowledge base, MCP and WhatsApp tabs', async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page);

    await page.goto(`${PROJECT_BASE}/assistant`);
    await expect(page.getByRole('heading', { level: 1, name: 'المساعد الذكي' })).toBeVisible();
    await expect(page.getByText('Valider le plan de coffrage indice C')).toBeVisible();
    await page.screenshot({
      path: 'docs/screenshots/13-assistant-overview.png',
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'المساعد' }).click();
    await expect(page.getByText('المحادثات')).toBeVisible();
    await page
      .getByRole('button', { name: /Quel est le dosage du beton/ })
      .first()
      .click();
    await expect(page.getByText('المصادر', { exact: true })).toBeVisible();
    await expect(page.getByText('350 kg par metre cube').first()).toBeVisible();
    await page.screenshot({
      path: 'docs/screenshots/14-assistant-chat.png',
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'قاعدة المعارف' }).click();
    await expect(page.getByText('Rapport de contrôle béton — démo IA').first()).toBeVisible();
    await expect(page.getByText('مهام الفهرسة')).toBeVisible();
    await page.screenshot({
      path: 'docs/screenshots/15-assistant-documents.png',
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'أدوات MCP' }).click();
    await expect(page.getByText('search_documents')).toBeVisible();
    await page.screenshot({
      path: 'docs/screenshots/16-assistant-mcp.png',
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'WhatsApp' }).click();
    await expect(page.getByText('إعداد WhatsApp Business')).toBeVisible();
    await expect(page.getByText('الرمز محفوظ')).toBeVisible();
    await page.screenshot({
      path: 'docs/screenshots/17-assistant-whatsapp.png',
      fullPage: true,
    });
  });
});
