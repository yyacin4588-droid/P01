import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { Database } from '@p01/db';
import { env } from '../config/env.js';
import { createAuth } from './auth.js';
import type { AuthSessionInfo } from './decorators.js';

type AuthInstance = Awaited<ReturnType<typeof createAuth>>;

@Injectable()
export class AuthService implements OnModuleInit {
  private authInstance: AuthInstance | null = null;

  constructor(@Inject(Database) private readonly db: Database) {}

  async onModuleInit(): Promise<void> {
    this.authInstance = await createAuth(this.db, {
      baseUrl: env.betterAuthUrl,
      secret: env.betterAuthSecret,
      totpIssuer: env.totpIssuer,
      trustedOrigins: [env.webOrigin, env.apiPublicUrl],
      isProduction: env.isProduction,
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
    const result = await this.instance.api.getSession({ headers });
    if (!result) {
      return null;
    }
    return result as unknown as AuthSessionInfo;
  }
}
