import { Logger, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { env } from './config/env.js';

export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('P01 Platform API')
    .setDescription(
      'Construction and engineering project management API. All tenant-scoped ' +
        'endpoints enforce PostgreSQL row-level security in addition to role permissions.',
    )
    .setVersion('0.1.0')
    .addCookieAuth('better-auth.session_token')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config);
}

export interface CreateAppOptions {
  readonly enableSwagger?: boolean;
}

export async function createApp(options: CreateAppOptions = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const logger = new Logger('Bootstrap');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.enableCors({
    origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cookie', 'X-Requested-With'],
    exposedHeaders: ['Content-Disposition'],
    maxAge: 600,
  });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const express = app.getHttpAdapter().getInstance() as {
    set: (key: string, value: unknown) => void;
    disable: (key: string) => void;
  };
  express.set('trust proxy', 1);
  express.disable('x-powered-by');

  if (options.enableSwagger !== false && !env.isProduction) {
    const document = buildOpenApiDocument(app);
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: 'api/openapi.json',
    });
    logger.log('OpenAPI documentation available at /api/docs');
  }

  return app;
}
