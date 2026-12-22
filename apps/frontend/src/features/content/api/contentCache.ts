import type { QueryClient } from '@tanstack/solid-query';

import { contentKeys } from './contentQueryKeys';

export const contentCache = {
  invalidate: {
    all: (queryClient: QueryClient) =>
      queryClient.invalidateQueries({ queryKey: contentKeys.all }),
  },
} as const;
