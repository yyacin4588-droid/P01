import { z } from 'zod';
import { uuidSchema } from './common';

export const globalSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
  projectId: uuidSchema.optional(),
});

export type GlobalSearchQuery = z.infer<typeof globalSearchQuerySchema>;
