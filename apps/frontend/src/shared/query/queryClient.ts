import { MutationCache, QueryClient } from '@tanstack/solid-query';

import { logError } from '@/shared/log';

declare module '@tanstack/solid-query' {
  interface Register {
    mutationMeta: {
      /** As `isExpected` below, for the outcomes only this mutation expects. */
      isExpected?: (error: unknown) => boolean;
    };
  }
}

type QueryClientOptions = {
  /** Outcomes of a mutation that are not failures, such as a cancel by the user. */
  isExpected?: (error: unknown) => boolean;
};

export const createQueryClient = ({ isExpected }: QueryClientOptions = {}) => {
  // A mutation that waits for another one fails with the same error.
  const logged = new WeakSet<object>();

  return new QueryClient({
    // Callers ignore the promise of `mutate`, and toasts do not reach the log.
    mutationCache: new MutationCache({
      onError: (error: unknown, _variables, _context, mutation) => {
        if (isExpected?.(error) || mutation.meta?.isExpected?.(error)) {
          return;
        }

        if (typeof error === 'object' && error !== null) {
          if (logged.has(error)) {
            return;
          }

          logged.add(error);
        }

        logError('Mutation failed:', error);
      },
    }),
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
