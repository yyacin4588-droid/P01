'use client';

import { useQueryClient } from '@tanstack/react-query';
import { PROJECT_ROLES } from '@p01/shared';
import { AlertTriangle, Bell, CheckCheck, Info, Inbox, TriangleAlert } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Popover, PopoverContent, PopoverTrigger, Skeleton, cn } from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { formatRelativeTime } from '@/lib/format';
import { useMarkAllNotificationsRead, useMarkNotificationRead } from '@/lib/mutations';
import { useNotificationStream, type NotificationStreamStatus } from '@/lib/notifications-stream';
import { useNotifications } from '@/lib/queries';
import { queryKeys } from '@/lib/query-keys';
import type { NotificationPage, NotificationRecord } from '@/lib/types';
import { useWorkspace } from '@/components/workspace/workspace-context';

function severityIcon(severity: NotificationRecord['severity']) {
  if (severity === 'critical') {
    return <TriangleAlert className="size-4 text-destructive" aria-hidden="true" />;
  }
  if (severity === 'warning') {
    return <AlertTriangle className="size-4 text-warning" aria-hidden="true" />;
  }
  return <Info className="size-4 text-info" aria-hidden="true" />;
}

export function NotificationsCenter() {
  const t = useTranslations('notifications');
  const types = useTranslations('notifications.types');
  const membersT = useTranslations('members.roles');
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { tenant } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [streamStatus, setStreamStatus] = useState<NotificationStreamStatus>('connecting');

  const notifications = useNotifications(tenant.id);
  const markRead = useMarkNotificationRead(tenant.id);
  const markAllRead = useMarkAllNotificationsRead(tenant.id);

  const renderType = useCallback(
    (notification: NotificationRecord): string => {
      if (notification.title) {
        return notification.title;
      }
      const typeKey = notification.type.replaceAll('.', '_');
      if (!types.has(typeKey)) {
        return types('unknown');
      }
      const rawRole = notification.data.projectRole;
      const role =
        typeof rawRole === 'string' && (PROJECT_ROLES as readonly string[]).includes(rawRole)
          ? membersT(rawRole)
          : typeof rawRole === 'string'
            ? rawRole
            : '';
      return types(typeKey, {
        project: String(notification.data.projectName ?? ''),
        role,
      });
    },
    [membersT, types],
  );

  const handleNotification = useCallback(
    (notification: NotificationRecord) => {
      queryClient.setQueryData<NotificationPage>(queryKeys.notifications(tenant.id), (current) => {
        if (!current) {
          return {
            items: [notification],
            page: 1,
            pageSize: 20,
            total: 1,
            unreadCount: notification.readAt ? 0 : 1,
          };
        }
        if (current.items.some((item) => item.id === notification.id)) {
          return current;
        }
        return {
          ...current,
          items: [notification, ...current.items].slice(0, current.pageSize),
          total: current.total + 1,
          unreadCount: current.unreadCount + (notification.readAt ? 0 : 1),
        };
      });
      toast(renderType(notification), {
        description:
          notification.body ??
          (notification.severity === 'critical' ? t('severity.critical') : undefined),
        icon: severityIcon(notification.severity),
      });
    },
    [queryClient, renderType, t, tenant.id],
  );

  useNotificationStream({
    tenantId: tenant.id,
    enabled: true,
    onNotification: handleNotification,
    onStatusChange: setStreamStatus,
  });

  const data = notifications.data;
  const unreadCount = data?.unreadCount ?? 0;

  const openNotification = (notification: NotificationRecord) => {
    if (!notification.readAt) {
      markRead.mutate(notification.id);
    }
    if (notification.projectId) {
      setOpen(false);
      router.push(`/t/${tenant.slug}/p/${notification.projectId}/dashboard`);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            unreadCount > 0
              ? `${t('title')} (${t('unreadCount', { count: unreadCount })})`
              : t('title')
          }
        >
          <Bell aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -end-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-destructive-foreground"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(24rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">{t('title')}</p>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            disabled={unreadCount === 0 || markAllRead.isPending}
            onClick={() => {
              markAllRead.mutate(undefined, {
                onSuccess: () => {
                  toast.success(t('allRead'));
                },
              });
            }}
          >
            <CheckCheck aria-hidden="true" />
            {t('markAllRead')}
          </Button>
        </div>

        {streamStatus === 'error' ? (
          <p
            role="status"
            className="border-b border-warning/30 bg-warning/10 px-3 py-1.5 text-xs text-warning-foreground dark:text-warning"
          >
            {t('streamError')}
          </p>
        ) : null}

        <div className="max-h-[22rem] overflow-y-auto">
          {notifications.isPending ? (
            <div className="space-y-2 p-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : notifications.isError ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              <p>{t('streamError')}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  void notifications.refetch();
                }}
              >
                {t('title')}
              </Button>
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Inbox className="size-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">{t('emptyTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('emptyBody')}</p>
            </div>
          ) : (
            <ul>
              {data.items.map((notification) => (
                <li key={notification.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => openNotification(notification)}
                    className={cn(
                      'flex w-full items-start gap-2.5 px-3 py-3 text-start transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      notification.readAt ? 'opacity-75' : 'bg-primary/[0.03]',
                    )}
                  >
                    <span className="mt-0.5 shrink-0">{severityIcon(notification.severity)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-2">
                        <span className="line-clamp-2 flex-1 text-sm font-medium">
                          {renderType(notification)}
                        </span>
                        {notification.readAt ? null : (
                          <span
                            aria-hidden="true"
                            className="mt-1 size-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </span>
                      {notification.body ? (
                        <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                          {notification.body}
                        </span>
                      ) : null}
                      <span className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                          {t(`severity.${notification.severity}`)}
                        </Badge>
                        <span>{formatRelativeTime(notification.createdAt, locale)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
