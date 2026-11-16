import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { DomainError } from '@p01/shared';
import { chromium, type Browser } from 'playwright';

export interface PdfRenderOptions {
  readonly landscape?: boolean;
  readonly footerHtml?: string;
}

/**
 * Single Chromium instance shared by every HTML-to-PDF flow (exports, DOE,
 * project archive). Reusing one browser avoids paying the launch cost per
 * document and keeps the renderer lifecycle in one place.
 */
@Injectable()
export class PdfRenderer implements OnModuleDestroy {
  private readonly logger = new Logger(PdfRenderer.name);
  private browserPromise: Promise<Browser> | null = null;

  async render(html: string, options: PdfRenderOptions = {}): Promise<Buffer> {
    const browser = await this.getBrowser();
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape: options.landscape ?? false,
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: options.footerHtml ?? '<div></div>',
        margin: { top: '14mm', bottom: '16mm', left: '10mm', right: '10mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await context.close();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.browserPromise) {
      return;
    }
    const pending = this.browserPromise;
    this.browserPromise = null;
    try {
      const browser = await pending;
      await browser.close();
    } catch {
      // The renderer never started; nothing to close.
    }
  }

  private async getBrowser(): Promise<Browser> {
    if (!this.browserPromise) {
      this.browserPromise = chromium.launch({ headless: true }).catch((error: unknown) => {
        this.browserPromise = null;
        this.logger.error(
          'Chromium launch failed for PDF rendering',
          error instanceof Error ? error.stack : String(error),
        );
        throw new DomainError(
          'EXPORT_RENDERER_UNAVAILABLE',
          'The PDF renderer is not available on this server',
          503,
        );
      });
    }
    return this.browserPromise;
  }
}
