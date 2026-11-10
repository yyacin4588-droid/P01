import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap.js';
import { env } from './config/env.js';

async function main(): Promise<void> {
  const app = await createApp();
  await app.listen(env.port, '0.0.0.0');
  new Logger('Bootstrap').log(
    `P01 API listening on ${env.apiPublicUrl} (${env.nodeEnv})`,
  );
}

void main().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');
  logger.error(
    'API failed to start',
    error instanceof Error ? error.stack : String(error),
  );
  process.exitCode = 1;
});
