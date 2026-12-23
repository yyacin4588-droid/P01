export type MailLocale = 'ar' | 'fr' | 'en';

export interface MailTemplate {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export interface MailTemplateInput {
  readonly name: string;
  readonly url: string;
}

const appName = 'P01 Platform';

export function normalizeMailLocale(locale: string | null | undefined): MailLocale {
  if (locale === 'fr' || locale === 'en' || locale === 'ar') {
    return locale;
  }
  if (typeof locale === 'string') {
    const base = locale.toLowerCase().split(/[-_]/)[0];
    if (base === 'fr' || base === 'en' || base === 'ar') {
      return base;
    }
  }
  return 'ar';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function textBody(
  greeting: string,
  paragraphs: readonly string[],
  buttonLabel: string,
  url: string,
): string {
  return [
    greeting,
    '',
    ...paragraphs.flatMap((paragraph) => [paragraph, '']),
    `${buttonLabel}:`,
    url,
    '',
    appName,
  ].join('\n');
}

function htmlBody(input: {
  readonly dir: 'rtl' | 'ltr';
  readonly greeting: string;
  readonly paragraphs: readonly string[];
  readonly buttonLabel: string;
  readonly url: string;
  readonly fallbackLabel: string;
}): string {
  const paragraphs = input.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:24px;color:#334155;">${escapeHtml(paragraph)}</p>`,
    )
    .join('');
  const href = escapeHtml(input.url);
  return `<!doctype html>
<html lang="${input.dir === 'rtl' ? 'ar' : 'en'}" dir="${input.dir}">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
        <p style="margin:0 0 18px;font-size:13px;font-weight:700;letter-spacing:0.08em;color:#0f766e;">${appName}</p>
        <p style="margin:0 0 16px;font-size:16px;font-weight:600;color:#0f172a;">${escapeHtml(input.greeting)}</p>
        ${paragraphs}
        <p style="margin:22px 0;">
          <a href="${href}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:8px;">${escapeHtml(input.buttonLabel)}</a>
        </p>
        <p style="margin:0 0 8px;font-size:13px;line-height:20px;color:#64748b;">${escapeHtml(input.fallbackLabel)}</p>
        <p style="margin:0;font-size:13px;line-height:20px;word-break:break-all;"><a href="${href}" style="color:#0f766e;">${href}</a></p>
      </div>
      <p style="margin:16px 0 0;text-align:center;font-size:12px;color:#94a3b8;">${appName}</p>
    </div>
  </body>
</html>`;
}

const verificationCopy: Record<
  MailLocale,
  {
    readonly dir: 'rtl' | 'ltr';
    readonly subject: string;
    readonly greeting: (name: string) => string;
    readonly paragraphs: readonly string[];
    readonly button: string;
    readonly fallback: string;
  }
> = {
  ar: {
    dir: 'rtl',
    subject: `تأكيد البريد الإلكتروني — ${appName}`,
    greeting: (name: string) => `مرحبًا ${name || 'بك'}،`,
    paragraphs: [
      'يرجى تأكيد عنوان بريدك الإلكتروني لتفعيل الوصول إلى مساحة العمل.',
      'رابط التأكيد صالح لمدة 24 ساعة. إذا لم تنشئ هذا الحساب، يمكنك تجاهل هذه الرسالة.',
    ],
    button: 'تأكيد البريد الإلكتروني',
    fallback: 'إذا لم يعمل الزر، انسخ الرابط التالي وافتحه في المتصفح:',
  },
  fr: {
    dir: 'ltr',
    subject: `Confirmez votre adresse e-mail — ${appName}`,
    greeting: (name: string) => `Bonjour ${name || ''},`,
    paragraphs: [
      'Veuillez confirmer votre adresse e-mail pour activer l’accès à votre espace de travail.',
      'Ce lien de confirmation est valable 24 heures. Si vous n’avez pas créé ce compte, ignorez ce message.',
    ],
    button: 'Confirmer l’adresse e-mail',
    fallback: 'Si le bouton ne fonctionne pas, copiez et ouvrez ce lien dans votre navigateur :',
  },
  en: {
    dir: 'ltr',
    subject: `Verify your email address — ${appName}`,
    greeting: (name: string) => `Hello ${name || ''},`,
    paragraphs: [
      'Please verify your email address to activate access to your workspace.',
      'This verification link is valid for 24 hours. If you did not create this account, you can ignore this message.',
    ],
    button: 'Verify email address',
    fallback: 'If the button does not work, copy and open this link in your browser:',
  },
};

const passwordResetCopy: Record<
  MailLocale,
  {
    readonly dir: 'rtl' | 'ltr';
    readonly subject: string;
    readonly greeting: (name: string) => string;
    readonly paragraphs: readonly string[];
    readonly button: string;
    readonly fallback: string;
  }
> = {
  ar: {
    dir: 'rtl',
    subject: `إعادة تعيين كلمة المرور — ${appName}`,
    greeting: (name) => `مرحبًا ${name || 'بك'}،`,
    paragraphs: [
      'تلقّينا طلبًا لإعادة تعيين كلمة المرور الخاصة بحسابك.',
      'رابط إعادة التعيين صالح لمدة ساعة واحدة. إذا لم تطلب ذلك، تجاهل هذه الرسالة وستبقى كلمة مرورك كما هي.',
    ],
    button: 'إعادة تعيين كلمة المرور',
    fallback: 'إذا لم يعمل الزر، انسخ الرابط التالي وافتحه في المتصفح:',
  },
  fr: {
    dir: 'ltr',
    subject: `Réinitialiser votre mot de passe — ${appName}`,
    greeting: (name) => `Bonjour ${name || ''},`,
    paragraphs: [
      'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte.',
      'Ce lien de réinitialisation est valable une heure. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.',
    ],
    button: 'Réinitialiser le mot de passe',
    fallback: 'Si le bouton ne fonctionne pas, copiez et ouvrez ce lien dans votre navigateur :',
  },
  en: {
    dir: 'ltr',
    subject: `Reset your password — ${appName}`,
    greeting: (name) => `Hello ${name || ''},`,
    paragraphs: [
      'We received a request to reset the password for your account.',
      'This reset link is valid for one hour. If you did not request it, ignore this message and your password will remain unchanged.',
    ],
    button: 'Reset password',
    fallback: 'If the button does not work, copy and open this link in your browser:',
  },
};

export function renderVerificationEmail(
  locale: MailLocale,
  input: MailTemplateInput,
): MailTemplate {
  const copy = verificationCopy[locale];
  const greeting = copy.greeting(input.name);
  return {
    subject: copy.subject,
    text: textBody(greeting, copy.paragraphs, copy.button, input.url),
    html: htmlBody({
      dir: copy.dir,
      greeting,
      paragraphs: copy.paragraphs,
      buttonLabel: copy.button,
      url: input.url,
      fallbackLabel: copy.fallback,
    }),
  };
}

export function renderPasswordResetEmail(
  locale: MailLocale,
  input: MailTemplateInput,
): MailTemplate {
  const copy = passwordResetCopy[locale];
  const greeting = copy.greeting(input.name);
  return {
    subject: copy.subject,
    text: textBody(greeting, copy.paragraphs, copy.button, input.url),
    html: htmlBody({
      dir: copy.dir,
      greeting,
      paragraphs: copy.paragraphs,
      buttonLabel: copy.button,
      url: input.url,
      fallbackLabel: copy.fallback,
    }),
  };
}
