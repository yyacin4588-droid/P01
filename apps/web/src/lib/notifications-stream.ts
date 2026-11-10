'use client';

import { useEffect, useRef } from 'react';
import { API_URL } from './config';
import type { NotificationRecord } from './types';

export type NotificationStreamStatus = 'connecting' | 'open' | 'error';

export function useNotificationStream(options: {
  readonly tenantId: string | undefined;
  readonly enabled: boolean;
  readonly onNotification: (notification: NotificationRecord) => void;
  readonly onStatusChange?: (status: NotificationStreamStatus) => void;
}): void {
  const { tenantId, enabled, onNotification, onStatusChange } = options;
  const notificationRef = useRef(onNotification);
  const statusRef = useRef(onStatusChange);

  useEffect(() => {
    notificationRef.current = onNotification;
    statusRef.current = onStatusChange;
  }, [onNotification, onStatusChange]);

  useEffect(() => {
    if (!tenantId || !enabled) {
      return;
    }

    let source: EventSource;
    try {
      source = new EventSource(`${API_URL}/api/v1/tenants/${tenantId}/notifications/stream`, {
        withCredentials: true,
      });
    } catch {
      statusRef.current?.('error');
      return;
    }

    const handleNotification = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as NotificationRecord;
        notificationRef.current(payload);
      } catch {
        // Ignore malformed frames; the next poll will resend valid data.
      }
    };
    const handleOpen = () => {
      statusRef.current?.('open');
    };
    const handleError = () => {
      statusRef.current?.('error');
    };

    source.addEventListener('notification', handleNotification as EventListener);
    source.addEventListener('open', handleOpen);
    source.addEventListener('error', handleError);

    statusRef.current?.('connecting');

    return () => {
      source.removeEventListener('notification', handleNotification as EventListener);
      source.removeEventListener('open', handleOpen);
      source.removeEventListener('error', handleError);
      source.close();
    };
  }, [enabled, tenantId]);
}
