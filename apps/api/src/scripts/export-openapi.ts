import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOpenApiDocument, createApp } from '../bootstrap.js';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  const app = await createApp({ enableSwagger: false });
  try {
    const document = buildOpenApiDocument(app);
    const target = resolve(currentDirectory, '../../../../docs/api/openapi.json');
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
    process.stdout.write(`OpenAPI document written to ${target}\n`);
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
