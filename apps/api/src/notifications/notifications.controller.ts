import {
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Query,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  listNotifications,
  listNotificationsSince,
  markAllNotificationsRead,
  markNotificationRead,
} from '@p01/db';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
  tenantIdParamSchema,
  type ListNotificationsQuery,
  type NotificationIdParam,
  type TenantIdParam,
} from '@p01/schemas';
import { Observable } from 'rxjs';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const STREAM_POLL_INTERVAL_MS = 3_000;
const STREAM_HEARTBEAT_INTERVAL_MS = 15_000;

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/notifications')
@UseGuards(SessionGuard, TenantAccessGuard)
export class NotificationsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('tenant:read')
  @ApiOperation({ summary: 'List the notifications of the authenticated member' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Query(new ZodValidationPipe(listNotificationsQuerySchema)) query: ListNotificationsQuery,
  ) {
    return listNotifications(this.db, params.tenantId, user.id, query);
  }

  @Patch('read-all')
  @RequirePermission('tenant:read')
  @ApiOperation({ summary: 'Mark every notification of the authenticated member as read' })
  async readAll(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ): Promise<{ updated: number }> {
    return { updated: await markAllNotificationsRead(this.db, params.tenantId, user.id) };
  }

  @Patch(':notificationId/read')
  @RequirePermission('tenant:read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  async read(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(notificationIdParamSchema)) params: NotificationIdParam,
  ) {
    return {
      notification: await markNotificationRead(
        this.db,
        params.tenantId,
        user.id,
        params.notificationId,
      ),
    };
  }

  @Sse('stream')
  @RequirePermission('tenant:read')
  @ApiOperation({ summary: 'Stream new notifications of the authenticated member as SSE' })
  stream(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const seen = new Set<string>();
      let cursor = new Date(Date.now() - 5_000);
      let active = true;

      const poll = async (): Promise<void> => {
        if (!active) {
          return;
        }
        try {
          const items = await listNotificationsSince(this.db, params.tenantId, user.id, cursor);
          for (const item of items) {
            if (seen.has(item.id)) {
              continue;
            }
            seen.add(item.id);
            subscriber.next({ type: 'notification', data: item });
          }
          const last = items[items.length - 1];
          if (last) {
            cursor = new Date(last.createdAt);
          }
          if (seen.size > 500) {
            const retained = [...seen].slice(-250);
            seen.clear();
            for (const id of retained) {
              seen.add(id);
            }
          }
        } catch (error) {
          subscriber.error(error);
        }
      };

      void poll();
      const pollTimer = setInterval(() => {
        void poll();
      }, STREAM_POLL_INTERVAL_MS);
      const heartbeatTimer = setInterval(() => {
        subscriber.next({ type: 'heartbeat', data: { at: new Date().toISOString() } });
      }, STREAM_HEARTBEAT_INTERVAL_MS);

      return () => {
        active = false;
        clearInterval(pollTimer);
        clearInterval(heartbeatTimer);
      };
    });
  }
}
