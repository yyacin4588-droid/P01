import { decryptString, encryptString } from '@p01/shared/encryption';
import { customType } from 'drizzle-orm/pg-core';

/**
 * Transparent AES-256-GCM column type. Values are encrypted by the application before
 * they reach PostgreSQL and decrypted only by the application process that holds the key.
 */
export const encryptedText = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'text';
  },
  toDriver(value: string): string {
    return encryptString(value);
  },
  fromDriver(value: string): string {
    return decryptString(value);
  },
});
