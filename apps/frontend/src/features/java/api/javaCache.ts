import type { QueryClient } from '@tanstack/solid-query';

import { invalidateAnew } from '@/shared/query';

import { javaKeys } from './javaQueryKeys';

export const javaCache = {
  invalidate: {
    list: (queryClient: QueryClient) =>
      invalidateAnew(queryClient, { queryKey: javaKeys.list() }),
    activeInstallations: (queryClient: QueryClient) =>
      invalidateAnew(queryClient, {
        queryKey: javaKeys.activeInstallations(),
      }),
  },
};
