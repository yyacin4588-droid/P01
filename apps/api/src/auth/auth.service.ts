import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { Database } from '@p01/db';
import { env } from '../config/env.js';
import { MailerService } from '../mail/mailer.service.js';
import { createAuth } from './auth.js';
import type { AuthSessionInfo } from './decorators.js';

type AuthInstance = Awaited<ReturnType<typeof createAuth>>;

@Injectable()
export class AuthService implements OnModuleInit {
  private authInstance: AuthInstance | null = null;

  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(MailerService) private readonly mailer: MailerService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.authInstance = await createAuth(this.db, {
      baseUrl: env.betterAuthUrl,
      secret: env.betterAuthSecret,
      totpIssuer: env.totpIssuer,
      trustedOrigins: [env.webOrigin, env.apiPublicUrl],
      isProduction: env.isProduction,
      mailer: this.mailer,
    });
  }

  get instance(): AuthInstance {
    if (!this.authInstance) {
      throw new Error('Authentication is not initialized');
    }
    return this.authInstance;
  }

  get database(): Database {
    return this.db;
  }

  async getSession(headers: Headers): Promise<AuthSessionInfo | null> {
    // Always read the authoritative session from the database so email
    // verification and session revocation take effect immediately rather than
    // waiting for the signed cookie cache to expire.
    const result = await this.instance.api.getSession({
      headers,
      query: { disableCookieCache: true },
    });
    if (!result) {
      return null;
    }
    return result as unknown as AuthSessionInfo;
  }
}
