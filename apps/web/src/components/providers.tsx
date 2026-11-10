'use client';

import { DirectionProvider } from '@radix-ui/react-direction';
import { TooltipProvider } from '@p01/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { ThemeProvider, useResolvedTheme } from '@/lib/theme';

function AppToaster({ direction }: { readonly direction: 'rtl' | 'ltr' }) {
  const theme = useResolvedTheme();
  return (
    <Toaster
      dir={direction}
      theme={theme}
      position={direction === 'rtl' ? 'bottom-left' : 'bottom-right'}
      closeButton
      richColors
    />
  );
}

export function Providers({
  children,
  direction,
}: {
  readonly children: ReactNode;
  readonly direction: 'rtl' | 'ltr';
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
          mutations: {
            retry: 0,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <DirectionProvider dir={direction}>
        <TooltipProvider delayDuration={250}>
          <ThemeProvider />
          {children}
          <AppToaster direction={direction} />
        </TooltipProvider>
      </DirectionProvider>
    </QueryClientProvider>
  );
}
