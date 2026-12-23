import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

async function openDemoProject(page: Page): Promise<string> {
  await signIn(page);
  const search = page.getByRole('textbox', { name: 'ابحث بالاسم أو الرمز أو العميل…' });
  await search.fill('P01-DEMO');
  const demo = page.getByRole('link', { name: /P01-DEMO|برج الأعمال/ }).first();
  await expect(demo).toBeVisible();
  await demo.click();
  await expect(page).toHaveURL(/\/p\/[^/]+\/dashboard$/);
  const match = /^\/(?:ar|fr|en)\/t\/[^/]+\/p\/[^/]+/.exec(new URL(page.url()).pathname);
  if (!match) {
    throw new Error('Unable to resolve demo project base path');
  }
  return match[0];
}

test.describe('P2 redesign: search, quick actions, and dashboard gate', () => {
  test('search palette groups results, supports keyboard and states, and quick actions respect context', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const projectBase = await openDemoProject(page);

    const trigger = page.getByRole('button', { name: /ابحث عن مشروع أو صفحة/ }).first();
    await trigger.click();
    const dialog = page.getByRole('dialog');
    const input = dialog.getByRole('textbox', { name: 'بحث شامل' });
    await expect(input).toBeFocused();

    // Documents and plans are grouped with project context and references.
    await input.fill('مخطط');
    const results = dialog.locator('#search-results');
    await expect(results.getByText('المخططات', { exact: true }).first()).toBeVisible();
    await expect(results).toContainText('PLN-101');
    await expect(results).toContainText('برج الأعمال');
    await expect(results).toContainText(/من \d+ نتيجة/);

    // Debounced server request cancels stale responses: the latest query wins.
    await input.fill('تقرير');
    await expect(results.getByText('الوثائق', { exact: true }).first()).toBeVisible();
    await expect(results).toContainText('تقرير أسبوعي لتقدم الأشغال');
    await expect(results).not.toContainText('PLN-101');

    // Keyboard navigation changes the active option and Enter opens it.
    await expect(input).toHaveAttribute('aria-activedescendant', 'search-result-0');
    await page.keyboard.press('ArrowDown');
    await expect(input).toHaveAttribute('aria-activedescendant', 'search-result-1');
    await page.keyboard.press('ArrowUp');
    await expect(input).toHaveAttribute('aria-activedescendant', 'search-result-0');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    // Server failure shows an inline alert with retry while local results stay usable.
    await page.route('**/api/v1/tenants/*/search*', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await trigger.click();
    await input.fill('تقرير المختبر');
    await expect(page.getByRole('alert')).toContainText('تعذّر تحميل نتائج البحث.', {
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: 'إعادة المحاولة' })).toBeVisible();
    await page.unroute('**/api/v1/tenants/*/search*');
    await page.keyboard.press('Escape');

    // Empty state for a query with no local or server matches.
    await trigger.click();
    await input.fill('zzzz-no-match-zzzz');
    await expect(dialog.getByText('لا نتائج مطابقة.')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');

    // Quick action "رفع وثيقة" opens the document creation dialog in context.
    await page.getByRole('button', { name: 'إجراءات سريعة' }).click();
    await page.getByRole('menuitem', { name: /رفع وثيقة/ }).click();
    await expect(page).toHaveURL(/\/documents\?new=1$/);
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'إنشاء وثيقة' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    // Quick action "تسجيل تحفظ" opens the reserve dialog on the snags tab.
    await page.getByRole('button', { name: 'إجراءات سريعة' }).click();
    await page.getByRole('menuitem', { name: /تسجيل تحفظ/ }).click();
    await expect(page).toHaveURL(/\/observations\?tab=snags&new=1$/);
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'تسجيل تحفظة' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    // Quick action "فتح الزيارات" navigates to the visits register.
    await page.getByRole('button', { name: 'إجراءات سريعة' }).click();
    await page.getByRole('menuitem', { name: /فتح الزيارات/ }).click();
    await expect(page).toHaveURL(new RegExp(`${projectBase}/visits$`));
  });

  test('P2 acceptance gate: find document, record reserve, open invoice on desktop and mobile', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const projectBase = await openDemoProject(page);
    const suffix = uniqueCode('GATE');

    // Every indicator group remains reachable from the collapsed analytics panel.
    const indicatorToggle = page.getByRole('button', { name: /جميع مجموعات المؤشرات/ });
    await expect(indicatorToggle).toHaveAttribute('aria-expanded', 'false');
    await indicatorToggle.click();
    await expect(indicatorToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#all-indicators').getByText(/10 مؤشرات/)).toHaveCount(10);
    await indicatorToggle.click();

    // Find a document through the global search and land on its filtered register.
    await page
      .getByRole('button', { name: /ابحث عن مشروع أو صفحة/ })
      .first()
      .click();
    const input = page.getByRole('textbox', { name: 'بحث شامل' });
    await input.fill('تقرير أسبوعي');
    const result = page.getByRole('option', { name: /تقرير أسبوعي لتقدم الأشغال/ }).first();
    await expect(result).toBeVisible();
    await result.click();
    await expect(page).toHaveURL(/\/documents\?search=/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'الوثائق والأرشفة GED' }),
    ).toBeVisible();
    await expect(
      page.locator('tr', { hasText: 'تقرير أسبوعي لتقدم الأشغال' }).first(),
    ).toBeVisible();

    // Record a reserve from the contextual quick action.
    const snagTitle = `P2 gate reserve ${suffix}`;
    await page.goto(`${projectBase}/dashboard`);
    await page.getByRole('button', { name: 'إجراءات سريعة' }).click();
    await page.getByRole('menuitem', { name: /تسجيل تحفظ/ }).click();
    const snagDialog = page.getByRole('dialog');
    await expect(snagDialog.getByRole('heading', { name: 'تسجيل تحفظة' })).toBeVisible();
    await page.locator('#snag-reference').fill(`SNAG-${suffix}`);
    await page.locator('#snag-title').fill(snagTitle);
    await page.locator('#snag-description').fill('Fissure constatée sur le voile axe B');
    await snagDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(snagDialog).toBeHidden();
    await expect(page.locator('tr', { hasText: snagTitle })).toBeVisible();

    // Create an invoice from the filtered finance view and open it on desktop.
    const invoiceReference = `INV-${suffix}`;
    const invoiceTitle = `Invoice ${suffix}`;
    await page.goto(`${projectBase}/quantities?section=finance&view=invoices`);
    await page.getByRole('button', { name: 'فاتورة جديدة' }).first().click();
    const invoiceDialog = page.getByRole('dialog');
    await invoiceDialog.getByRole('combobox', { name: 'المتدخل' }).click();
    await page.getByRole('option').first().click();
    await page.locator('#invoice-reference').fill(invoiceReference);
    await page.locator('#invoice-title').fill(invoiceTitle);
    await page.locator('#invoice-date').fill('2026-12-23');
    await page.locator('#invoice-amount').fill('1250');
    await invoiceDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(invoiceDialog).toBeHidden();
    const desktopRow = page.locator('tbody tr', { hasText: invoiceReference });
    await expect(desktopRow).toBeVisible();
    await expect(desktopRow).toContainText('مستلمة');
    await desktopRow.getByRole('button', { name: 'تعديل' }).click();
    await expect(page.getByRole('dialog', { name: 'تعديل الفاتورة' })).toBeVisible();
    await page.keyboard.press('Escape');

    // Open the same invoice on mobile through the card list.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'networkidle' });
    const mobileList = page.locator('ul[aria-label="الفواتير"]');
    await expect(mobileList).toBeVisible();
    const mobileCard = mobileList.locator('li', { hasText: invoiceReference });
    await expect(mobileCard).toBeVisible();
    await expect(mobileCard).toContainText('مستلمة');
    await expect(mobileCard.getByRole('button', { name: 'تعديل' })).toBeVisible();
    await mobileCard.getByRole('button', { name: 'تعديل' }).click();
    const mobileEdit = page.getByRole('dialog', { name: 'تعديل الفاتورة' });
    await expect(mobileEdit).toBeVisible();
    const box = await mobileEdit.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width };
    });
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(390);
    await page.keyboard.press('Escape');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(overflow).toBe(true);

    // Dashboard deep link to filtered records honours pending certifications.
    await page.setViewportSize({ width: 1440, height: 1000 });
    const dashboardRequests: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (
        request.method() === 'GET' &&
        (url.includes('/dashboard/') || url.includes('/structure') || url.includes('/members'))
      ) {
        dashboardRequests.push(url);
      }
    });
    await page.goto(`${projectBase}/dashboard`, { waitUntil: 'networkidle' });
    const scopedDashboardRequests = dashboardRequests.filter((url) =>
      url.includes(projectBase.split('/p/')[1] ?? ''),
    );
    expect(scopedDashboardRequests.length).toBeLessThanOrEqual(7);
    expect(dashboardRequests.some((url) => url.includes('/dashboard/general'))).toBe(false);
    await expect(page.getByRole('heading', { name: 'مؤشرات الأولوية' })).toBeVisible();
    const pendingItem = page.locator('li', { hasText: 'شهادات أشغال في الانتظار' });
    if ((await pendingItem.count()) > 0) {
      await pendingItem
        .first()
        .getByRole('link', { name: /فتح السجل/ })
        .click();
      await expect(page).toHaveURL(/section=finance&view=certifications&status=pending/);
      await expect(page.getByRole('tab', { name: 'شهادات الأشغال', selected: true })).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'تصفية حسب الحالة' })).toContainText(
        'في الانتظار',
      );
    }

    // No foreign tenant metadata is exposed by search or forbidden project scope.
    const apiUrl = (process.env.E2E_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
    const meResponse = await page.request.get(`${apiUrl}/api/v1/me`);
    expect(meResponse.ok()).toBe(true);
    const me = (await meResponse.json()) as { memberships: { tenantId: string }[] };
    const tenantId = me.memberships[0]?.tenantId;
    expect(tenantId).toBeTruthy();
    const alphaSearch = await page.request.get(
      `${apiUrl}/api/v1/tenants/${tenantId}/search?q=Projet`,
    );
    expect(alphaSearch.ok()).toBe(true);
    const body = await alphaSearch.text();
    expect(body).not.toContain('admin.b@p01.test');
    expect(body).not.toContain('beta-ingenierie');
    expect(body).not.toContain('Sara Beta');

    // A known reserve/task/document from a different project must not leak into this project.
    await page
      .getByRole('button', { name: /ابحث عن مشروع أو صفحة/ })
      .first()
      .click();
    const scopedInput = page.getByRole('textbox', { name: 'بحث شامل' });
    await scopedInput.fill('P2-MY09JAY9');
    const scopedResults = page.getByRole('dialog').locator('#search-results');
    await expect(scopedResults).not.toContainText('P2 reserve P2-MY09JAY9');
    await expect(scopedResults).not.toContainText('P2 report P2-MY09JAY9');
    await page.keyboard.press('Escape');
  });
});
