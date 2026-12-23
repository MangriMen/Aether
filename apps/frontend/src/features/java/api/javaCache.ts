import type { QueryClient } from '@tanstack/solid-query';

import { javaKeys } from './javaQueryKeys';

export const javaCache = {
  invalidate: {
    list: (queryClient: QueryClient) =>
      queryClient.invalidateQueries({
        queryKey: javaKeys.list(),
      }),
    activeInstallations: (queryClient: QueryClient) =>
      queryClient.invalidateQueries({
        queryKey: javaKeys.activeInstallations(),
      }),
  },
};
