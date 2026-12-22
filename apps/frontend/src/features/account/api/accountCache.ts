import type { QueryClient } from '@tanstack/solid-query';

import { accountKeys } from './accountQueryKeys';

export const accountCache = {
  invalidate: {
    list: (queryClient: QueryClient) =>
      queryClient.invalidateQueries({ queryKey: accountKeys.list() }),
  },
} as const;
