'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { createQueryClient } from '@/lib/query';
import { watchAppearance } from '@/lib/theme';
import { AuthProvider } from './auth/AuthProvider';
import { SettingsSync } from './auth/SettingsSync';
import { ToastProvider } from './ui/Toast';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  useEffect(() => watchAppearance(), []);
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <SettingsSync />
          {children}
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
