import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { signIn, uniqueCode } from './support/auth';

const ifcFixture = resolve('packages/bim/test/fixtures/minimal.ifc');

const PUBLIC_STATE = { cookies: [], origins: [] };

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  return errors;
}

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(sizes.scrollWidth, `${label} horizontal overflow`).toBeLessThanOrEqual(
    sizes.clientWidth + 1,
  );
}

test.describe('P3.1 landing page', () => {
  test.use({ storageState: PUBLIC_STATE });

  test('explains the product, switches stages, translations, theme and mobile menu', async ({
    page,
  }) => {
    const consoleErrors = collectConsoleErrors(page);
    await page.goto('/ar');

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(
      page.getByRole('heading', { level: 1, name: /من أول مخطط.*تسليم المشروع/ }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'إنشاء حساب' }).first()).toHaveAttribute(
      'href',
      '/ar/sign-up',
    );
    await expect(page.getByRole('link', { name: 'تسجيل الدخول' }).first()).toHaveAttribute(
      'href',
      '/ar/sign-in',
    );

    for (const anchor of ['features', 'lifecycle', 'preview', 'roles', 'security']) {
      await expect(page.locator(`#${anchor}`)).toHaveCount(1);
    }
    await expect(page.getByText('بيانات تجريبية — لا إجراءات حقيقية').first()).toBeVisible();
    const preview = page.locator('#preview');
    await page.getByRole('tab', { name: /التخطيط/ }).click();
    await expect(preview.getByRole('heading', { name: 'المخططات والاعتمادات' })).toBeVisible();
    await page.getByRole('tab', { name: /التنفيذ/ }).click();
    await expect(preview.getByRole('heading', { name: 'زيارة الموقع والملاحظات' })).toBeVisible();
    await expect(preview.getByText('زيارة الموقع — المبنى B / الطابق R3')).toBeVisible();
    await page.getByRole('tab', { name: /الجودة والمالية/ }).click();
    await expect(preview.getByRole('heading', { name: 'الجودة والمالية' })).toBeVisible();
    await page.getByRole('tab', { name: /الاستلام/ }).click();
    await expect(preview.getByRole('heading', { name: 'الاستلام والتسليم' })).toBeVisible();

    await page.getByRole('button', { name: 'تبديل المظهر' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'تبديل المظهر' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    await expect(page.getByRole('heading', { level: 3, name: 'مدير المشروع' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'فريق الموقع' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'عزل بيانات الشركات' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'سجل تدقيق موثوق' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'أنشئ حسابك وابدأ مشروعك الأول' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'لديك حساب؟ سجّل الدخول' })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);

    await page.getByRole('button', { name: 'اللغة' }).click();
    await page.getByRole('menuitem', { name: 'Français' }).click();
    await expect(page).toHaveURL(/\/fr$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(
      page.getByRole('heading', { level: 1, name: /Du premier plan.*réception des travaux/ }),
    ).toBeVisible();
    await page.getByRole('tab', { name: /Suivi des travaux/ }).click();
    await expect(
      page.locator('#preview').getByRole('heading', { name: 'Visite de chantier et observations' }),
    ).toBeVisible();
    await expect(page.locator('#preview')).toContainText(
      'Visite de chantier — Bâtiment B / Niveau R3',
    );

    await page.goto('/en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { level: 1, name: /From the first drawing.*project handover/ }),
    ).toBeVisible();

    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  });

  test('keeps the mobile menu keyboard accessible and avoids overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/ar');
    await expectNoHorizontalOverflow(page, 'landing 390');

    const menuButton = page.getByRole('button', { name: 'القائمة' });
    await menuButton.click();
    await expect(page.locator('#landing-mobile-nav')).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#landing-mobile-nav')).toBeHidden();
    await expect(menuButton).toBeFocused();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    await page.locator('#preview').scrollIntoViewIfNeeded();
    await expect(page.locator('#preview')).toBeVisible();

    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/ar');
    await expectNoHorizontalOverflow(page, 'landing 320');
  });
});

test.describe('P3.2 authentication and onboarding', () => {
  test.describe('public authentication forms', () => {
    test.use({ storageState: PUBLIC_STATE });

    test('keeps the locale across landing and sign-up and preserves values on errors', async ({
      page,
    }) => {
      await page.goto('/fr');
      await page.getByRole('link', { name: 'Créer un compte' }).first().click();
      await expect(page).toHaveURL(/\/fr\/sign-up$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Créer un compte' })).toBeVisible();
      await expect(page.getByText('Que se passe-t-il après la création du compte ?')).toBeVisible();
      await expect(page.getByText('Aucun projet n’est créé automatiquement.')).toBeVisible();

      await page.getByRole('button', { name: 'Créer le compte' }).click();
      await expect(page.locator('#name')).toBeFocused();
      await expect(page.locator('#name')).toHaveAttribute('aria-invalid', 'true');

      await page.locator('#name').fill('P3 Test User');
      await page.locator('#email').fill('not-an-email');
      await page.locator('#password').fill('short');
      await page.getByRole('button', { name: 'Créer le compte' }).click();
      await expect(page.locator('#email')).toBeFocused();
      await expect(page.locator('#email')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#password')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#name')).toHaveValue('P3 Test User');
      await expect(page.locator('#email')).toHaveValue('not-an-email');

      await page.route('**/api/auth/sign-up/email', async (route) => {
        await new Promise((resolvePromise) => setTimeout(resolvePromise, 300));
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'INTERNAL_SERVER_ERROR', message: 'Simulated failure' }),
        });
      });
      await page.locator('#email').fill(`p3-${Date.now()}@example.invalid`);
      await page.locator('#password').fill('ValidPassword123');
      await page.getByRole('button', { name: 'Créer le compte' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Création…' })).toBeVisible();
      const alert = page.locator('[role="alert"]:not(#__next-route-announcer__)');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText(
        'Vérifiez les informations saisies. Si l’adresse est déjà utilisée, connectez-vous au lieu de créer un nouveau compte.',
      );
      await expect(page.locator('#name')).toHaveValue('P3 Test User');
      await expect(page.locator('#email')).toHaveValue(/p3-/);
      await expect(page.locator('#password')).toHaveValue('ValidPassword123');

      await page.goto('/fr/sign-in');
      await expect(page.getByRole('heading', { level: 1, name: 'Connexion' })).toBeVisible();
      await expect(page.getByRole('link', { name: /Mot de passe oublié/ })).toHaveAttribute(
        'href',
        '/fr/forgot-password',
      );
      await page.getByRole('link', { name: /Mot de passe oublié/ }).click();
      await expect(page).toHaveURL(/\/fr\/forgot-password$/);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Réinitialiser le mot de passe' }),
      ).toBeVisible();
    });

    test('shows sign-in waiting and failure states with next-step guidance', async ({ page }) => {
      await page.route('**/api/auth/sign-in/email', async (route) => {
        await new Promise((resolvePromise) => setTimeout(resolvePromise, 400));
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'INVALID_EMAIL_OR_PASSWORD',
            message: 'Invalid email or password',
          }),
        });
      });
      await page.goto('/ar/sign-in');
      await expect(page.getByRole('heading', { level: 1, name: 'تسجيل الدخول' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'نسيت كلمة المرور؟' })).toHaveAttribute(
        'href',
        '/ar/forgot-password',
      );
      await page.locator('#email').fill('p3-signin@example.invalid');
      await page.locator('#password').fill('WrongPassword123');
      await page.getByRole('button', { name: 'دخول' }).click();
      await expect(page.getByText('جارٍ التحقق من بيانات الدخول…')).toBeVisible();
      const alert = page.locator('[role="alert"]:not(#__next-route-announcer__)');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
      await expect(alert).toContainText('تأكد من البريد الإلكتروني وكلمة المرور ثم أعد المحاولة.');
      await expect(page.locator('#email')).toHaveValue('p3-signin@example.invalid');
    });
  });

  test('onboarding explains the destination, lists existing workspaces and validates fields', async ({
    page,
  }) => {
    await signIn(page);
    await page.goto('/ar/onboarding');
    await expect(page.getByRole('heading', { level: 1, name: 'أنشئ شركتك الأولى' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'الانضمام إلى مساحة عمل موجودة' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Alpha Construction|alpha-construction/i }).first(),
    ).toHaveAttribute('href', /\/t\/[^/]+\/projects$/);
    await expect(page.getByText('إلى أين ستنتقل؟')).toBeVisible();
    await expect(
      page.getByText(
        'إنشاء مساحة عمل ينقلك إلى قائمة مشاريع الشركة الجديدة، وليس إلى مشروع منشأ تلقائيًا.',
      ),
    ).toBeVisible();

    await page.locator('#tenant-name').fill('P3 Validation Company');
    await page.locator('#tenant-slug').fill('Bad Slug!');
    await page.getByRole('button', { name: 'إنشاء الشركة' }).click();
    await expect(page.getByText('استخدم حروفًا لاتينية صغيرة وأرقامًا وشرطات فقط.')).toBeVisible();
    await expect(page.locator('#tenant-slug')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#tenant-name')).toHaveValue('P3 Validation Company');
    await expect(page.locator('#tenant-slug')).toHaveValue('Bad Slug!');
  });
});

test.describe('P3.3 and P3.4 BIM and assistant', () => {
  test('uses the viewer first, keeps filters, falls back without WebGL and keeps chat context', async ({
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
    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const projectDialog = page.getByRole('dialog');
    await expect(projectDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(suffix);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('P3 Client');
    await projectDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(projectDialog).toBeHidden();

    await page.getByRole('link', { name: projectName }).click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();
    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard\/?$/, '');

    // ── BIM: the viewer is the default tab and shows the import next step ───
    await page.goto(`${projectBase}/bim`);
    await expect(page.getByRole('heading', { level: 1, name: 'BIM والتوأم الرقمي' })).toBeVisible();
    await expect(
      page.getByRole('tab', { name: 'العارض ثلاثي الأبعاد', selected: true }),
    ).toBeVisible();
    await expect(page.getByText('لم يُستورد أي نموذج بعد')).toBeVisible();
    await page.getByRole('button', { name: 'الانتقال إلى النماذج' }).click();
    await expect(page.getByRole('tab', { name: 'النماذج', selected: true })).toBeVisible();

    const modelName = `Architecture ${suffix}`;
    await page.getByRole('button', { name: 'استيراد نموذج IFC' }).first().click();
    const modelDialog = page.getByRole('dialog');
    await page.locator('#bim-model-name').fill(modelName);
    await page.locator('#bim-model-file').setInputFiles(ifcFixture);
    await modelDialog.getByRole('button', { name: 'استيراد نموذج IFC' }).click();
    await expect(modelDialog).toBeHidden();
    await expect(page.getByRole('cell', { name: 'جاهز', exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });

    // ── Viewer filters are collapsible and keep state across tab switches ───
    await page.getByRole('tab', { name: 'العارض ثلاثي الأبعاد' }).click();
    const modelPanel = page.getByRole('button', { name: 'فلاتر النموذج' });
    const propertiesPanel = page.getByRole('button', { name: 'خصائص العناصر' });
    await expect(modelPanel).toHaveAttribute('aria-expanded', 'true');
    await expect(propertiesPanel).toHaveAttribute('aria-expanded', 'true');
    await modelPanel.click();
    await expect(modelPanel).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#bim-model-panel')).toBeHidden();

    await page.getByRole('combobox', { name: 'حالة العنصر' }).click();
    await page.getByRole('option', { name: 'قادم', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'حالة العنصر' })).toContainText('قادم');
    await propertiesPanel.click();
    await expect(propertiesPanel).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#bim-properties-panel')).toBeHidden();

    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
    await page.getByRole('tab', { name: 'النماذج' }).click();
    await page.getByRole('tab', { name: 'العارض ثلاثي الأبعاد' }).click();
    await expect(modelPanel).toHaveAttribute('aria-expanded', 'false');
    await expect(propertiesPanel).toHaveAttribute('aria-expanded', 'false');
    await propertiesPanel.click();
    await expect(page.getByRole('combobox', { name: 'حالة العنصر' })).toContainText('قادم');

    // ── Without WebGL the viewer shows a readable fallback list ─────────────
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type.toLowerCase().includes('webgl')) {
          return null;
        }
        return (original as (...parameters: unknown[]) => unknown).call(this, type, ...args);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.reload();
    const fallback = page.getByRole('region', {
      name: 'العارض ثلاثي الأبعاد غير متاح على هذا الجهاز',
    });
    await expect(fallback).toBeVisible({ timeout: 60_000 });
    await expect(fallback.getByText('العناصر المتاحة')).toBeVisible();
    await page.getByRole('tab', { name: 'الكميات' }).click();
    await expect(page.getByText('إجمالي العناصر', { exact: true })).toBeVisible();

    // ── Assistant: chat is primary, history is collapsible, URL reopens it ─
    await page.goto(`${projectBase}/assistant`);
    await expect(page.getByRole('heading', { level: 1, name: 'المساعد الذكي' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'المساعد', selected: true })).toBeVisible();
    const historyToggle = page.getByRole('button', { name: 'السجل السابق' });
    await expect(historyToggle).toHaveAttribute('aria-expanded', 'false');
    await historyToggle.click();
    await expect(historyToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#assistant-history')).toBeVisible();
    await expect(page.getByText('لا توجد محادثات لهذا المشروع.')).toBeVisible();
    await historyToggle.click();
    await expect(page.locator('#assistant-history')).toBeHidden();

    const composer = page.getByRole('textbox', { name: 'اطرح سؤالًا عن المشروع…' });
    await expect(composer).toBeVisible();
    await composer.fill('ما هي التحفظات المفتوحة في المشروع؟');
    await page.getByRole('button', { name: 'إرسال السؤال' }).click();
    await expect(page).toHaveURL(/\/assistant\?conversation=/);
    const conversationUrl = page.url();
    await expect(composer).toHaveValue('');
    await expect(page.getByText('ما هي التحفظات المفتوحة في المشروع؟').first()).toBeVisible();

    await historyToggle.click();
    const historyPanel = page.locator('#assistant-history');
    await expect(historyPanel.getByRole('button').first()).toBeVisible();
    await page.getByRole('button', { name: 'محادثة جديدة' }).click();
    await expect(page).not.toHaveURL(/conversation=/);
    await expect(page.getByText('اطرح سؤالك الأول')).toBeVisible();
    await expect(composer).toBeFocused();

    // Reloading a conversation link reopens the right thread.
    await page.goto(conversationUrl);
    await expect(page.getByRole('tab', { name: 'المساعد', selected: true })).toBeVisible();
    await expect(page.getByText('ما هي التحفظات المفتوحة في المشروع؟').first()).toBeVisible();
    await expect(composer).toHaveValue('');

    // An unknown conversation id is discarded instead of opening another thread.
    await page.goto(`${projectBase}/assistant?conversation=not-a-project-conversation`);
    await expect(page).not.toHaveURL(/conversation=/);
    await expect(page.getByText('اطرح سؤالك الأول')).toBeVisible();

    // ── Inline send failure keeps the question, offers retry and edit ───────
    let attempts = 0;
    await page.route('**/api/v1/tenants/*/projects/*/ai/ask', async (route) => {
      attempts += 1;
      if (attempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Simulated assistant failure' }),
        });
        return;
      }
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
      await route.continue();
    });
    const failingQuestion = 'سؤال للتحقق من حالة الخطأ';
    await composer.fill(failingQuestion);
    await page.getByRole('button', { name: 'إرسال السؤال' }).click();
    const sendAlert = page.locator('[role="alert"]:not(#__next-route-announcer__)');
    await expect(sendAlert).toBeVisible();
    await expect(sendAlert.getByText('تعذّر إرسال السؤال')).toBeVisible();
    await expect(
      sendAlert.getByText('سؤالك محفوظ في الحقل. أعد المحاولة أو عدّل الصياغة.'),
    ).toBeVisible();
    await expect(composer).toHaveValue(failingQuestion);

    await sendAlert.getByRole('button', { name: 'تعديل السؤال' }).click();
    await expect(composer).toBeFocused();
    await sendAlert.getByRole('button', { name: 'إعادة المحاولة' }).click();
    await expect(page.getByText('المساعد يحلل بيانات المشروع…')).toBeVisible();
    await expect(sendAlert).toBeHidden();
    await expect(page).toHaveURL(/\/assistant\?conversation=/);
    await expect(composer).toHaveValue('');
    await expect(page.getByText(failingQuestion).first()).toBeVisible();
  });
});
