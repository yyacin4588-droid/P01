import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

const PDF_FIXTURE = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'utf8',
);

const PNG_FIXTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function kpiCard(page: Page, label: string) {
  return page.getByText(label, { exact: true }).locator('..');
}

async function openAnalytics(page: Page, id: string) {
  const toggle = page.locator(`button[aria-controls="${id}"]`);
  if ((await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
  }
  await expect(page.locator(`#${id}`)).toBeVisible();
}

test.describe('P2 GED and site operations journey', () => {
  test('runs documents, reserves, quality, meetings and exports end to end', async ({ page }) => {
    test.setTimeout(240_000);
    await signIn(page);

    const suffix = uniqueCode('P2');
    const projectName = `P2 Project ${suffix}`;
    const projectCode = suffix;

    // Create an isolated project for the journey.
    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    // P1.3: empty submit focuses the first invalid field and shows inline errors.
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(page.locator('#project-code')).toBeFocused();
    await expect(projectDialog.locator('[role="alert"]').first()).toBeVisible();
    await page.locator('#project-code').fill(projectCode);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P2 Client');
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard$/, '');

    // ── GED: create a report, upload a version, record a visa ────────────────
    const documentCode = `DOC-${suffix}`;
    const documentTitle = `P2 report ${suffix}`;

    await page.goto(`${projectBase}/documents`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'الوثائق والأرشفة GED' }),
    ).toBeVisible();
    await expect(page.getByText('لا توجد وثائق بعد')).toBeVisible();
    const summaryGroup = page.getByRole('group', { name: 'ملخص سريع واختصارات الفلترة' });
    await expect(summaryGroup).toBeVisible();
    await expect(summaryGroup.getByRole('button', { name: /قيد المراجعة/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(summaryGroup.getByRole('button', { name: /بدون إصدار/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    // P1.1: G02 analytics is a named, collapsible view.
    const g02Toggle = page.getByRole('button', { name: 'التحليل المعماري G02' });
    await expect(g02Toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#g02-analytics')).toBeHidden();
    await g02Toggle.click();
    await expect(g02Toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('heading', { name: 'لوحة القيادة المعمارية (G02)' })).toBeVisible();
    await g02Toggle.click();
    await expect(page.locator('#g02-analytics')).toBeHidden();

    await page.getByRole('button', { name: 'وثيقة جديدة' }).first().click();
    const documentDialog = page.getByRole('dialog');
    await expect(documentDialog.getByRole('heading', { name: 'إنشاء وثيقة' })).toBeVisible();
    // P1.3: inline validation, first-invalid focus, scoped draft and unsaved guard.
    await documentDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(page.locator('#document-code')).toBeFocused();
    await expect(documentDialog.locator('[role="alert"]').first()).toBeVisible();
    await page.locator('#document-code').fill(documentCode);
    await page.locator('#document-title').fill(documentTitle);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            Object.keys(sessionStorage).filter((key) => key.startsWith('p01-draft:document:'))
              .length,
        ),
      )
      .toBe(1);
    const draftKey = await page.evaluate(
      () =>
        Object.keys(sessionStorage).find((key) => key.startsWith('p01-draft:document:')) ?? null,
    );
    expect(draftKey).not.toBeNull();
    if (!draftKey) {
      throw new Error('Expected a scoped draft key for the document form.');
    }
    await page.keyboard.press('Escape');
    const discardDialog = page.getByRole('dialog', { name: 'تغييرات غير محفوظة' });
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: 'متابعة التعديل' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page.locator('#document-code')).toHaveValue(documentCode);
    await expect(page.locator('#document-title')).toHaveValue(documentTitle);
    await documentDialog.getByRole('combobox', { name: 'النوع' }).click();
    await page.getByRole('option', { name: 'تقرير', exact: true }).click();
    await documentDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(documentDialog).toBeHidden();
    await expect
      .poll(() => page.evaluate((key) => sessionStorage.getItem(key), draftKey))
      .toBeNull();

    await page.getByRole('button', { name: documentTitle }).click();
    const documentDetail = page.getByRole('dialog');
    await expect(documentDetail.getByRole('heading', { name: documentTitle })).toBeVisible();

    await page
      .locator('#document-version-file')
      .setInputFiles({ name: 'p2-report.pdf', mimeType: 'application/pdf', buffer: PDF_FIXTURE });
    await page.locator('#document-version-revision').fill('A');
    await documentDetail.getByRole('button', { name: 'رفع الإصدار' }).click();
    await expect(documentDetail.getByText('قيد المراجعة', { exact: true })).toBeVisible();

    await documentDetail.getByRole('button', { name: 'تسجيل الاعتماد' }).click();
    await expect(
      documentDetail.getByText('يوجد اعتماد مسجل لهذا الإصدار ولا يمكن تغييره.'),
    ).toBeVisible();
    await expect(documentDetail.getByText('معتمدة', { exact: true })).toBeVisible();
    await documentDetail.getByRole('button', { name: 'إغلاق' }).click();
    await expect(documentDetail).toBeHidden();

    // G06 document KPI reflects the created document.
    await expect(kpiCard(page, 'إجمالي الوثائق').getByText('1', { exact: true })).toBeVisible();

    // P1.1: labelled table region, search, distinct no-results state and filter reset.
    const documentsRegion = page.getByRole('region', { name: 'سجل الوثائق' });
    await expect(documentsRegion).toBeVisible();
    await expect(documentsRegion).toHaveAttribute('tabindex', '0');
    await expect(page.getByRole('status').first()).toContainText('عنصر واحد');
    const searchInput = page.getByRole('textbox', { name: 'بحث بالرمز أو العنوان…' });
    await searchInput.fill(documentCode);
    await expect(page.locator('tbody tr', { hasText: documentTitle })).toBeVisible();
    await searchInput.fill('zz-no-such-document');
    await expect(page.getByText('لا نتائج مطابقة')).toBeVisible();
    await expect(page.getByText('عدّل البحث أو التصفية.')).toBeVisible();
    await page.getByRole('button', { name: 'مسح التصفية' }).first().click();
    await expect(page.locator('tbody tr', { hasText: documentTitle })).toBeVisible();

    // Summary chips act as quick filters and reflect pressed state.
    const inReviewChip = summaryGroup.getByRole('button', { name: /قيد المراجعة/ });
    await inReviewChip.click();
    await expect(inReviewChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'مسح التصفية' }).first()).toBeVisible();
    await inReviewChip.click();
    await expect(inReviewChip).toHaveAttribute('aria-pressed', 'false');
    const missingVersionChip = summaryGroup.getByRole('button', { name: /بدون إصدار/ });
    await missingVersionChip.click();
    await expect(missingVersionChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('لا نتائج مطابقة')).toBeVisible();
    await missingVersionChip.click();
    await expect(page.locator('tbody tr', { hasText: documentTitle })).toBeVisible();

    // Export explains which filters it honours.
    await page.getByRole('button', { name: 'تصدير' }).click();
    const exportMenu = page.getByRole('menu');
    await expect(exportMenu).toContainText('يصدّر كل وثائق المشروع');
    await expect(exportMenu).toContainText('لا يطبّق التصدير البحث');
    await page.keyboard.press('Escape');

    // P1.3: mobile shell presents company/project names, a full breadcrumb dialog,
    // a labelled drawer, 44px controls, and a card list without horizontal overflow.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('ul[aria-label="سجل الوثائق"]')).toBeVisible();
    await expect(page.locator('main table')).toBeHidden();
    const header = page.locator('header');
    await expect(header).toContainText('Alpha Construction');
    await expect(header).toContainText(projectName);
    await header.getByRole('button', { name: 'عرض المسار الكامل' }).click();
    const trailDialog = page.getByRole('dialog', { name: 'مسار التنقل الكامل' });
    await expect(trailDialog).toBeVisible();
    const trailNav = trailDialog.getByRole('navigation', { name: 'مسار التنقل' });
    await expect(trailNav).toContainText('الرئيسية');
    await expect(trailNav).toContainText('المشاريع');
    await expect(trailNav).toContainText(projectName);
    await expect(trailNav).toContainText('الوثائق والأرشفة GED');
    await page.keyboard.press('Escape');
    await expect(trailDialog).toBeHidden();
    await expect(header.getByRole('button', { name: 'عرض المسار الكامل' })).toBeFocused();
    const menuTrigger = header.getByRole('button', { name: 'فتح القائمة' });
    await menuTrigger.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'قائمة التنقل' });
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('a[aria-current="page"]')).toContainText('الوثائق والأرشفة GED');
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menuTrigger).toBeFocused();
    const mobileDocuments = await page.evaluate(() => {
      const root = document.documentElement;
      const search = document.querySelector('input[aria-label="بحث بالرمز أو العنوان…"]');
      const firstCard = document.querySelector('ul[aria-label="سجل الوثائق"] li');
      const small = Array.from(
        document.querySelectorAll(
          'header button, main button, main input, main [role="combobox"], main [role="tab"]',
        ),
      )
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            style.visibility !== 'hidden' &&
            !element.closest('[hidden]')
          );
        })
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.height < 43.5 || rect.width < 43.5;
        })
        .map((element) => ({
          name: (element.getAttribute('aria-label') || element.textContent || '')
            .trim()
            .slice(0, 24),
          width: Math.round(element.getBoundingClientRect().width),
          height: Math.round(element.getBoundingClientRect().height),
        }));
      return {
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        searchTop: search ? Math.round(search.getBoundingClientRect().top) : -1,
        firstCardTop: firstCard ? Math.round(firstCard.getBoundingClientRect().top) : -1,
        small,
      };
    });
    expect(mobileDocuments.scrollWidth).toBeLessThanOrEqual(390);
    expect(mobileDocuments.searchTop).toBeGreaterThanOrEqual(0);
    expect(mobileDocuments.searchTop).toBeLessThan(844);
    expect(mobileDocuments.firstCardTop).toBeLessThan(844);
    expect(mobileDocuments.small).toEqual([]);
    // Mobile document dialog fits the viewport without inner horizontal overflow.
    await page.getByRole('button', { name: 'وثيقة جديدة' }).first().click();
    const mobileDocumentDialog = page.getByRole('dialog', { name: 'إنشاء وثيقة' });
    await expect(mobileDocumentDialog).toBeVisible();
    const dialogBox = await mobileDocumentDialog.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      };
    });
    expect(dialogBox.left).toBeGreaterThanOrEqual(0);
    expect(dialogBox.right).toBeLessThanOrEqual(390);
    expect(dialogBox.top).toBeGreaterThanOrEqual(0);
    expect(dialogBox.bottom).toBeLessThanOrEqual(844);
    expect(dialogBox.scrollWidth).toBeLessThanOrEqual(dialogBox.clientWidth + 1);
    await page.keyboard.press('Escape');
    await expect(mobileDocumentDialog).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.locator('main table')).toBeVisible();

    // ── Field: create a réserve, upload proof, raise → verify → close ────────
    const snagReference = `SNAG-${suffix}`;
    const snagTitle = `P2 reserve ${suffix}`;

    await page.goto(`${projectBase}/observations`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'الملاحظات والتحفظات' }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'التحفظات' }).click();

    await page.getByRole('button', { name: 'تحفظة جديدة' }).first().click();
    const snagDialog = page.getByRole('dialog');
    await page.locator('#snag-reference').fill(snagReference);
    await page.locator('#snag-title').fill(snagTitle);
    await page.locator('#snag-description').fill('Fissure constatée sur le voile axe B');
    await snagDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(snagDialog).toBeHidden();

    await page.getByRole('button', { name: snagTitle }).click();
    const snagDetail = page.getByRole('dialog');
    await expect(snagDetail.getByRole('heading', { name: snagTitle })).toBeVisible();

    await page
      .locator('#snag-proof-file')
      .setInputFiles({ name: 'p2-proof.png', mimeType: 'image/png', buffer: PNG_FIXTURE });
    await page.locator('#snag-proof-caption').fill('Preuve E2E');
    await snagDetail.getByRole('button', { name: 'رفع الإثبات' }).click();
    await expect(snagDetail.getByText('Preuve E2E')).toBeVisible();

    const transitions = snagDetail.locator('section[aria-labelledby="transitions-heading"]');
    await transitions.getByRole('button', { name: 'رفع', exact: true }).click();
    await expect(snagDetail.getByText('مرفوعة', { exact: true })).toBeVisible();
    await transitions.getByRole('button', { name: 'تحقق', exact: true }).click();
    await expect(snagDetail.getByText('متحقق منها', { exact: true })).toBeVisible();
    await transitions.getByRole('button', { name: 'إغلاق', exact: true }).click();
    await expect(snagDetail.getByText('مغلقة', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(snagDetail).toBeHidden();

    // G05 reserve KPIs reflect the closed réserve (analytics collapse by default).
    await openAnalytics(page, 'g05-analytics');
    await expect(kpiCard(page, 'تحفظات مغلقة').getByText('1', { exact: true })).toBeVisible();
    await expect(kpiCard(page, 'نسبة الرفع').getByText('100%', { exact: true })).toBeVisible();

    // ── Quality: create a passing check and verify the composite index ───────
    const checkReference = `QC-${suffix}`;
    const checkTitle = `P2 quality check ${suffix}`;

    await page.goto(`${projectBase}/quality`);
    await expect(page.getByRole('heading', { level: 1, name: 'الجودة والمراقبة' })).toBeVisible();

    await page.getByRole('button', { name: 'ضابط جديد' }).first().click();
    const checkDialog = page.getByRole('dialog');
    await page.locator('#quality-reference').fill(checkReference);
    await page.locator('#quality-title').fill(checkTitle);
    await checkDialog.getByRole('combobox', { name: 'النتيجة' }).first().click();
    await page.getByRole('option', { name: 'مطابق', exact: true }).click();
    await checkDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'منجز', exact: true }).click();
    await page.locator('#quality-checked-at').fill(new Date().toISOString().slice(0, 10));
    await checkDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(checkDialog).toBeHidden();
    await expect(page.locator('tbody tr', { hasText: checkTitle })).toBeVisible();

    await openAnalytics(page, 'g05-analytics');
    await expect(kpiCard(page, 'إجمالي الضوابط').getByText('1', { exact: true })).toBeVisible();
    await expect(kpiCard(page, 'ضوابط منجزة').getByText('1', { exact: true })).toBeVisible();
    await expect(kpiCard(page, 'مؤشر الجودة').getByText('100/100', { exact: true })).toBeVisible();

    // ── Collaboration: meeting → decision → generated task ──────────────────
    const meetingReference = `MTG-${suffix}`;
    const meetingTitle = `P2 meeting ${suffix}`;
    const decisionReference = `DEC-${suffix}`;
    const decisionTitle = `P2 decision ${suffix}`;
    const taskTitle = `P2 task ${suffix}`;

    await page.goto(`${projectBase}/meetings`);
    await expect(page.getByRole('heading', { level: 1, name: 'الاجتماعات والمهام' })).toBeVisible();

    await page.getByRole('button', { name: 'اجتماع جديد' }).first().click();
    const meetingDialog = page.getByRole('dialog');
    await page.locator('#meeting-reference').fill(meetingReference);
    await page.locator('#meeting-title').fill(meetingTitle);
    await page.locator('#meeting-scheduled-at').fill('2026-11-12T09:00');
    await meetingDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(meetingDialog).toBeHidden();
    await expect(page.locator('tbody tr', { hasText: meetingTitle })).toBeVisible();

    await page.getByRole('tab', { name: 'القرارات' }).click();
    await page.getByRole('button', { name: 'قرار جديد' }).first().click();
    const decisionDialog = page.getByRole('dialog');
    await page.locator('#decision-reference').fill(decisionReference);
    await page.locator('#decision-title').fill(decisionTitle);
    await page.locator('#decision-task-title').fill(taskTitle);
    await page.locator('#decision-task-due-date').fill('2026-11-20');
    await decisionDialog.getByRole('combobox', { name: 'مسند إلى' }).click();
    await page.getByRole('option', { name: 'Amine Alpha', exact: true }).click();
    await decisionDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(decisionDialog).toBeHidden();

    await page.getByRole('button', { name: decisionTitle }).click();
    const decisionDetail = page.getByRole('dialog');
    await expect(decisionDetail.getByRole('heading', { name: decisionTitle })).toBeVisible();
    await expect(decisionDetail.getByText(taskTitle, { exact: true })).toBeVisible();
    await decisionDetail.getByRole('button', { name: 'إغلاق' }).click();
    await expect(decisionDetail).toBeHidden();

    await page.getByRole('tab', { name: 'المهام' }).click();
    await expect(page.locator('tbody tr', { hasText: taskTitle })).toBeVisible();

    // Export the generated task list as an Excel workbook.
    const taskDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'تصدير' }).click();
    await page.getByRole('menuitem', { name: 'مصنف Excel' }).click();
    const taskDownload = await taskDownloadPromise;
    expect(taskDownload.suggestedFilename()).toMatch(/^tasks-.*\.xlsx$/);

    // ── Reports: the report appears in its tab and exports with the type filter
    await page.goto(`${projectBase}/reports`);
    await expect(page.getByRole('heading', { level: 1, name: 'التقارير والمحاضر' })).toBeVisible();
    await expect(page.getByRole('button', { name: documentTitle })).toBeVisible();

    await page.getByRole('tab', { name: 'المحاضر' }).click();
    await expect(page.getByText(documentTitle, { exact: true })).toHaveCount(0);

    await page.getByRole('tab', { name: 'التقارير', exact: true }).click();
    const reportDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'تصدير' }).click();
    await page.getByRole('menuitem', { name: 'مصنف Excel' }).click();
    const reportDownload = await reportDownloadPromise;
    expect(reportDownload.suggestedFilename()).toMatch(/^documents-.*\.xlsx$/);
  });
});
