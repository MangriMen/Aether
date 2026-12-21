import { QueryClient } from '@tanstack/solid-query';
import { describe, expect, it } from 'vitest';

import { deferred } from '../../../../test/deferred';
import { settingsCache } from '../settingsCache';
import { settingsKeys } from '../settingsQueryKeys';

describe('settingsCache.setCacheBusy', () => {
  it('stores the flag from the event', async () => {
    const queryClient = new QueryClient();

    await settingsCache.setCacheBusy(queryClient, true);

    expect(queryClient.getQueryData(settingsKeys.cacheBusy())).toBe(true);
  });

  it('is not overwritten by an answer that was already on its way', async () => {
    const queryClient = new QueryClient();
    const answer = deferred<boolean>();
    const inFlight = queryClient
      .fetchQuery({
        queryKey: settingsKeys.cacheBusy(),
        queryFn: () => answer.promise,
      })
      .catch(() => undefined);

    await settingsCache.setCacheBusy(queryClient, true);
    answer.resolve(false);
    await inFlight;
    // A macrotask runs only after every pending promise callback, the late answer's included.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(queryClient.getQueryData(settingsKeys.cacheBusy())).toBe(true);
  });
});
