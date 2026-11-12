import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

config({
  path: resolve(currentDirectory, '../../../.env.test'),
  override: false,
  quiet: true,
});

process.env.NODE_ENV = 'test';
process.env.BETTER_AUTH_URL = 'http://127.0.0.1:4100';
process.env.API_PUBLIC_URL = 'http://127.0.0.1:4100';
process.env.WHATSAPP_GRAPH_BASE_URL = 'http://127.0.0.1:4199';
