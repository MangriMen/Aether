import { QueryClient } from '@tanstack/solid-query';

export const createQueryClient = () => {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // 5 minutes
        staleTime: 5 * 60 * 1000,
        retry: false,
        refetchOnWindowFocus: false,
        // Every query and mutation is a local command to the backend: losing the network must not
        // pause them, or a screen would wait with no data and no error until the network is back.
        networkMode: 'always',
      },
      mutations: {
        networkMode: 'always',
      },
    },
  });
};
