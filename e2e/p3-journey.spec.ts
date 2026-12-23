import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

function kpiCard(page: Page, label: string) {
  return page.getByText(label, { exact: true }).locator('..');
}

test.describe('P3 planning, finance and resources journey', () => {
  test('runs schedule, certification, statement, invoice, payment and dashboards end to end', async ({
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

    const suffix = uniqueCode('P3');
    const projectName = `P3 Project ${suffix}`;
    const projectCode = suffix;

    // ── Create an execution project with a budget ───────────────────────────
    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(projectCode);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P3 Client');
    await page.locator('#project-budget').fill('1000000');
    await projectDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'تنفيذ', exact: true }).click();
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard\/?$/, '');
    const tenantRoot = projectBase.split('/p/')[0]!;

    // ── Planning: two activities, a finish-to-start link and the critical path
    const firstCode = `A1-${suffix}`;
    const secondCode = `A2-${suffix}`;
    const firstTitle = `Foundations ${suffix}`;
    const secondTitle = `Structure ${suffix}`;

    await page.goto(`${projectBase}/planning`);
    await expect(page.getByRole('heading', { level: 1, name: 'التخطيط والتقدم' })).toBeVisible();

    await page.getByRole('button', { name: 'نشاط جديد' }).first().click();
    const firstActivityDialog = page.getByRole('dialog');
    await page.locator('#activity-code').fill(firstCode);
    await page.locator('#activity-name').fill(firstTitle);
    await page.locator('#activity-start').fill('2026-01-05');
    await page.locator('#activity-end').fill('2026-01-09');
    await page.locator('#activity-progress').fill('100');
    await firstActivityDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'منتهية', exact: true }).click();
    await firstActivityDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(firstActivityDialog).toBeHidden();

    await page.getByRole('button', { name: 'نشاط جديد' }).first().click();
    const secondActivityDialog = page.getByRole('dialog');
    await page.locator('#activity-code').fill(secondCode);
    await page.locator('#activity-name').fill(secondTitle);
    await page.locator('#activity-start').fill('2026-01-12');
    await page.locator('#activity-end').fill('2026-01-14');
    await page.locator('#activity-progress').fill('50');
    await secondActivityDialog.getByRole('combobox', { name: 'الحالة' }).click();
    await page.getByRole('option', { name: 'جارية', exact: true }).click();
    await secondActivityDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(secondActivityDialog).toBeHidden();

    await expect(kpiCard(page, 'الأنشطة').getByText('2', { exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: firstCode, exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: secondCode, exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'تبعية جديدة' }).click();
    const dependencyDialog = page.getByRole('dialog');
    await dependencyDialog.getByRole('combobox', { name: 'النشاط السابق' }).click();
    await page.getByRole('option', { name: `${firstCode} — ${firstTitle}`, exact: true }).click();
    await dependencyDialog.getByRole('combobox', { name: 'النشاط اللاحق' }).click();
    await page.getByRole('option', { name: `${secondCode} — ${secondTitle}`, exact: true }).click();
    await dependencyDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(dependencyDialog).toBeHidden();

    await expect(page.getByText('FS', { exact: true })).toBeVisible();
    await expect(kpiCard(page, 'أنشطة حرجة').getByText('2', { exact: true })).toBeVisible();
    await expect(kpiCard(page, 'مدة المشروع').getByText('8 أيام', { exact: true })).toBeVisible();

    // ── Partners: create the contractor used by the finance cycle ───────────
    const stakeholderCode = `STK-${suffix}`;
    const stakeholderName = `Alpha contractor ${suffix}`;

    await page.goto(`${tenantRoot}/partners`);
    await expect(page.getByRole('heading', { level: 1, name: 'الشركات والشركاء' })).toBeVisible();
    await page.getByRole('button', { name: 'متدخل جديد' }).first().click();
    const stakeholderDialog = page.getByRole('dialog');
    await page.locator('#stakeholder-code').fill(stakeholderCode);
    await page.locator('#stakeholder-name').fill(stakeholderName);
    await stakeholderDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(stakeholderDialog).toBeHidden();
    await expect(page.getByText(stakeholderName, { exact: true })).toBeVisible();

    // ── Quantities and finance: quantity → certification → statement ────────
    const quantityCode = `Q-${suffix}`;
    const quantityTitle = `Reinforced concrete ${suffix}`;
    const certificationReference = `CERT-${suffix}`;
    const certificationTitle = `Certification ${suffix}`;
    const statementReference = `ST-${suffix}`;

    await page.goto(`${projectBase}/quantities`);
    await expect(page.getByRole('heading', { level: 1, name: 'الكميات والمالية' })).toBeVisible();
    await expect(page).toHaveURL(/\?section=quantities&view=quantities$/);
    const groupsNav = page.getByRole('navigation', { name: 'مجموعات الوجهات' });
    await expect(groupsNav.getByRole('button', { name: /الكميات والعقود/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(page.getByRole('tab', { name: 'الكميات', selected: true })).toBeVisible();
    await expect(page.locator('#finance-summary-heading')).toHaveCount(0);
    await page.getByRole('button', { name: 'بند كمية جديد' }).first().click();
    const quantityDialog = page.getByRole('dialog');
    await page.locator('#quantity-code').fill(quantityCode);
    await page.locator('#quantity-description').fill(quantityTitle);
    await page.locator('#quantity-contract').fill('100');
    await page.locator('#quantity-price').fill('100');
    await quantityDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(quantityDialog).toBeHidden();
    await expect(page.getByText(quantityCode, { exact: true })).toBeVisible();
    // P1.2: the populated table is a labelled, keyboard-scrollable region.
    const quantitiesRegion = page.getByRole('region', { name: 'الكميات' });
    await expect(quantitiesRegion).toBeVisible();
    await expect(quantitiesRegion).toHaveAttribute('tabindex', '0');

    // P1.2: the finance summary appears only inside the finance group.
    await groupsNav.getByRole('button', { name: /المالية/ }).click();
    await expect(page).toHaveURL(/\?section=finance&view=certifications$/);
    await expect(groupsNav.getByRole('button', { name: /المالية/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(page.getByRole('heading', { name: 'ملخص المالية' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'شهادات الأشغال', selected: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'الفواتير' })).toBeVisible();
    await page.getByRole('tab', { name: 'شهادات الأشغال' }).click();
    await page.getByRole('button', { name: 'شهادة أشغال جديدة' }).first().click();
    const certificationDialog = page.getByRole('dialog');
    await page.locator('#cert-reference').fill(certificationReference);
    await page.locator('#cert-title').fill(certificationTitle);
    await certificationDialog.getByRole('combobox', { name: 'الكمية' }).click();
    await page
      .getByRole('option', { name: `${quantityCode} — ${quantityTitle}`, exact: true })
      .click();
    await page.locator('#cert-line-quantity').fill('10');
    await certificationDialog.getByRole('button', { name: 'إضافة بند' }).click();
    await expect(certificationDialog.getByText(quantityCode, { exact: true })).toBeVisible();
    await certificationDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(certificationDialog).toBeHidden();

    const certificationRow = page.locator('tr', { hasText: certificationReference });
    await expect(certificationRow.getByText('مسودة', { exact: true })).toBeVisible();

    // draft → submitted → verified → certified.
    for (const [action, status] of [
      ['تقديم', 'مقدَّمة'],
      ['تحقق', 'مُتحقَّق منها'],
      ['اعتماد', 'معتمدة'],
    ] as const) {
      await certificationRow.getByRole('button', { name: 'إجراءات' }).click();
      await page.getByRole('menuitem', { name: action, exact: true }).click();
      await expect(certificationRow.getByText(status, { exact: true })).toBeVisible();
    }

    await page.getByRole('tab', { name: 'كشوف التقدم' }).click();
    await expect(page).toHaveURL(/\?section=finance&view=statements$/);
    await expect(page.getByRole('tab', { name: 'كشوف التقدم', selected: true })).toBeVisible();
    await page.getByRole('button', { name: 'كشف تقدم جديد' }).first().click();
    const statementDialog = page.getByRole('dialog');
    await page.locator('#statement-reference').fill(statementReference);
    await statementDialog.getByRole('checkbox').first().check();
    await statementDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(statementDialog).toBeHidden();

    const statementRow = page.locator('tr', { hasText: statementReference });
    await expect(statementRow.getByText('مسودة', { exact: true })).toBeVisible();

    // ── Invoice and payment settle the statement net amount ────────────────
    const invoiceReference = `INV-${suffix}`;
    const invoiceTitle = `Invoice ${suffix}`;
    const paymentReference = `PAY-${suffix}`;

    await page.getByRole('tab', { name: 'الفواتير' }).click();
    await expect(page).toHaveURL(/\?section=finance&view=invoices$/);
    await expect(page.getByRole('tab', { name: 'الفواتير', selected: true })).toBeVisible();
    await page.getByRole('button', { name: 'فاتورة جديدة' }).first().click();
    const invoiceDialog = page.getByRole('dialog');
    await invoiceDialog.getByRole('combobox', { name: 'المتدخل' }).click();
    await page
      .getByRole('option', { name: `${stakeholderCode} — ${stakeholderName}`, exact: true })
      .click();
    await invoiceDialog.getByRole('combobox', { name: 'كشف التقدم' }).click();
    await page.getByRole('option', { name: statementReference, exact: true }).click();
    await page.locator('#invoice-reference').fill(invoiceReference);
    await page.locator('#invoice-title').fill(invoiceTitle);
    await page.locator('#invoice-date').fill('2026-11-11');
    await page.locator('#invoice-amount').fill('950');
    await invoiceDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(invoiceDialog).toBeHidden();

    const invoiceRow = page.locator('tr', { hasText: invoiceReference });
    await expect(invoiceRow.getByText('مستلمة', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'الدفعات' }).click();
    await expect(page).toHaveURL(/\?section=finance&view=payments$/);
    await expect(page.getByRole('tab', { name: 'الدفعات', selected: true })).toBeVisible();
    await page.getByRole('button', { name: 'دفعة جديدة' }).first().click();
    const paymentDialog = page.getByRole('dialog');
    await paymentDialog.getByRole('combobox', { name: 'الفاتورة' }).click();
    await page
      .getByRole('option', { name: `${invoiceReference} — ${invoiceTitle}`, exact: true })
      .click();
    await page.locator('#payment-reference').fill(paymentReference);
    await page.locator('#payment-amount').fill('950');
    await paymentDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(paymentDialog).toBeHidden();
    await expect(page.getByText(paymentReference, { exact: true })).toBeVisible();

    // The fully paid invoice flips to the paid status.
    await page.getByRole('tab', { name: 'الفواتير' }).click();
    await expect(page).toHaveURL(/\?section=finance&view=invoices$/);
    await expect(page.getByRole('tab', { name: 'الفواتير', selected: true })).toBeVisible();
    await expect(
      page.locator('tr', { hasText: invoiceReference }).getByText('مدفوعة', { exact: true }),
    ).toBeVisible();

    // A 5% retention is generated automatically with the statement.
    await page.getByRole('tab', { name: 'الحجوزات' }).click();
    await expect(page).toHaveURL(/\?section=finance&view=retentions$/);
    await expect(page.getByRole('tab', { name: 'الحجوزات', selected: true })).toBeVisible();
    await expect(page.getByText('محجوزة', { exact: true }).first()).toBeVisible();

    // Finance KPIs: executed 1,000.00 and paid 950.00 in MAD.
    await expect(kpiCard(page, 'المبلغ المنفذ').getByText(/1[.,]000/)).toBeVisible();
    await expect(kpiCard(page, 'المدفوع').getByText(/950/)).toBeVisible();

    // P1.2: reload, history and direct links restore section/view.
    await page.reload();
    await expect(page).toHaveURL(/\?section=finance&view=retentions$/);
    await expect(page.getByRole('tab', { name: 'الحجوزات', selected: true })).toBeVisible();
    await expect(page.locator('#finance-summary-heading')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\?section=finance&view=invoices$/);
    await expect(page.getByRole('tab', { name: 'الفواتير', selected: true })).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\?section=finance&view=retentions$/);
    await expect(page.getByRole('tab', { name: 'الحجوزات', selected: true })).toBeVisible();

    await page.goto(`${projectBase}/quantities?section=finance&view=invoices`);
    await expect(page.getByRole('tab', { name: 'الفواتير', selected: true })).toBeVisible();
    await expect(page.locator('#finance-summary-heading')).toBeVisible();
    await expect(page.locator('tbody tr', { hasText: invoiceReference })).toContainText('مدفوعة');

    // Unknown or mismatched destinations show no data or finance summary.
    await page.goto(`${projectBase}/quantities?section=finance&view=unknown-destination`);
    await expect(page.getByRole('heading', { name: 'هذه الوجهة غير متاحة' })).toBeVisible();
    await expect(page.locator('#finance-summary-heading')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByText(invoiceReference, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'العودة إلى الوجهة المتاحة' }).click();
    await expect(page).toHaveURL(/\?section=quantities&view=quantities$/);
    await expect(page.getByRole('tab', { name: 'الكميات', selected: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'هذه الوجهة غير متاحة' })).toHaveCount(0);

    await page.goto(`${projectBase}/quantities?section=resources&view=invoices`);
    await expect(page.getByRole('heading', { name: 'هذه الوجهة غير متاحة' })).toBeVisible();
    await expect(page.locator('#finance-summary-heading')).toHaveCount(0);
    await page.getByRole('button', { name: 'العودة إلى الوجهة المتاحة' }).click();
    await expect(page).toHaveURL(/\?section=quantities&view=quantities$/);

    // Resources group: four views and no finance summary.
    await groupsNav.getByRole('button', { name: /الموارد/ }).click();
    await expect(page).toHaveURL(/\?section=resources&view=materials$/);
    await expect(page.getByRole('tab', { name: 'المواد', selected: true })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(4);
    await expect(page.locator('#finance-summary-heading')).toHaveCount(0);
    await page.getByRole('tab', { name: 'المخزون' }).click();
    await expect(page).toHaveURL(/\?section=resources&view=stock$/);

    // Mobile: direct invoice link, mobile card list, no page overflow,
    // 44px controls, invoice edit panel, and resources navigation.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${projectBase}/quantities?section=finance&view=invoices`);
    await expect(page.getByRole('tab', { name: 'الفواتير', selected: true })).toBeVisible();
    await expect(page.locator('#finance-summary-heading')).toBeVisible();
    const invoiceListMobile = page.locator('ul[aria-label="الفواتير"]');
    await expect(invoiceListMobile).toBeVisible();
    const invoiceRowMobile = invoiceListMobile.locator('li', { hasText: invoiceReference });
    await expect(invoiceRowMobile).toBeVisible();
    await expect(invoiceRowMobile).toContainText('مدفوعة');
    const mobileFinance = await page.evaluate(() => {
      const root = document.documentElement;
      const small = Array.from(
        document.querySelectorAll(
          'main button, main [role="tab"], main input, main [role="combobox"]',
        ),
      )
        .filter((element) => {
          const bounds = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            bounds.width > 0 &&
            bounds.height > 0 &&
            style.visibility !== 'hidden' &&
            !element.closest('[hidden]')
          );
        })
        .filter((element) => {
          const bounds = element.getBoundingClientRect();
          return bounds.height < 43.5 || bounds.width < 43.5;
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
        small,
      };
    });
    expect(mobileFinance.scrollWidth).toBeLessThanOrEqual(390);
    expect(mobileFinance.small).toEqual([]);
    await invoiceRowMobile.getByRole('button', { name: 'تعديل' }).click();
    const invoiceDialogMobile = page.getByRole('dialog', { name: 'تعديل الفاتورة' });
    await expect(invoiceDialogMobile).toBeVisible();
    const invoiceDialogBox = await invoiceDialogMobile.evaluate((element) => {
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
    expect(invoiceDialogBox.left).toBeGreaterThanOrEqual(0);
    expect(invoiceDialogBox.right).toBeLessThanOrEqual(390);
    expect(invoiceDialogBox.top).toBeGreaterThanOrEqual(0);
    expect(invoiceDialogBox.bottom).toBeLessThanOrEqual(844);
    expect(invoiceDialogBox.scrollWidth).toBeLessThanOrEqual(invoiceDialogBox.clientWidth + 1);
    await page.keyboard.press('Escape');
    await expect(invoiceDialogMobile).toBeHidden();
    await groupsNav.getByRole('button', { name: /الموارد/ }).click();
    await expect(page).toHaveURL(/\?section=resources&view=materials$/);
    await expect(page.getByRole('tab', { name: 'المواد', selected: true })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 720 });

    // ── G04 and G07 project dashboards reflect the journey ─────────────────
    await page.goto(`${projectBase}/dashboard`);
    const allIndicators = page.getByRole('button', { name: /جميع مجموعات المؤشرات/ });
    if ((await allIndicators.getAttribute('aria-expanded')) === 'false') {
      await allIndicators.click();
    }
    await expect(
      page.locator('#all-indicators').getByText('لوحة قيادة الأشغال', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('#all-indicators').getByText(/81[.,]3\s*%/)).toBeVisible();
    await expect(
      page.locator('#all-indicators').getByText('لوحة القيادة المالية', { exact: true }),
    ).toBeVisible();
    await expect(
      page.locator('#all-indicators').getByText('المنفذ', { exact: true }).locator('..'),
    ).toContainText(/1[.,]000/);
    await expect(
      page.locator('#all-indicators').getByText('المدفوع', { exact: true }).locator('..'),
    ).toContainText(/950/);

    // ── G01 tenant overview stays consistent with the new execution project ─
    await page.goto(`${tenantRoot}/projects`);
    await expect(page.getByRole('heading', { level: 1, name: 'المشاريع' })).toBeVisible();
    const activeProjectsCard = page.getByText('المشاريع النشطة', { exact: true }).locator('..');
    await expect(activeProjectsCard.locator('p')).toHaveText(/^[1-9]\d*$/);
    const averageProgressCard = page.getByText('متوسط التقدم', { exact: true }).locator('..');
    await expect(averageProgressCard.locator('p')).toHaveText(/%\s*$/);
    await expect(page.getByText('الوضعية المالية حسب العملة', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: projectName })).toBeVisible();
  });
});
