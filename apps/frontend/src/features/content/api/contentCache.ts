import type { QueryClient } from '@tanstack/solid-query';

import { contentKeys } from './contentQueryKeys';

export const contentCache = {
  invalidate: {
    all: (queryClient: QueryClient) =>
      queryClient.invalidateQueries({ queryKey: contentKeys.all }),
    // The list alone: what was read from one provider stays. A first read still on its way
    // would be taken as the answer, so it is called off.
    providers: async (queryClient: QueryClient) => {
      const filters = { queryKey: contentKeys.providers(), exact: true };

      await queryClient.cancelQueries(filters);
      await queryClient.invalidateQueries(filters);
    },
  },
} as const;
