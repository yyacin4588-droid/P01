import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';

export const listNotificationsQuerySchema = paginationSchema
  .extend({
    unreadOnly: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const notificationIdParamSchema = z.object({
  tenantId: uuidSchema,
  notificationId: uuidSchema,
});

export type NotificationIdParam = z.infer<typeof notificationIdParamSchema>;
