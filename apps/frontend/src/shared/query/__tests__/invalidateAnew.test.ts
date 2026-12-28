import { QueryClient, QueryObserver } from '@tanstack/solid-query';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { deferred } from '@/test/deferred';

import { invalidateAnew } from '../invalidateAnew';

const KEY = ['approvals'];

const observe = (
  queryClient: QueryClient,
  queryFn: () => Promise<string[]>,
) => {
  const observer = new QueryObserver(queryClient, { queryKey: KEY, queryFn });

  onTestFinished(observer.subscribe(() => {}));
};

describe('invalidateAnew', () => {
  it('reads again after a first load that was in flight', async () => {
    const queryClient = new QueryClient();
    const first = deferred<string[]>();
    const queryFn = vi
      .fn<() => Promise<string[]>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(['asked since']);
    observe(queryClient, queryFn);

    const done = invalidateAnew(queryClient, { queryKey: KEY });
    first.resolve([]);
    await done;

    expect(queryClient.getQueryData(KEY)).toEqual(['asked since']);
  });

  it('reads once when nothing was in flight', async () => {
    const queryClient = new QueryClient();
    const queryFn = vi.fn<() => Promise<string[]>>().mockResolvedValue([]);
    observe(queryClient, queryFn);
    await vi.waitFor(() => expect(queryClient.getQueryData(KEY)).toEqual([]));

    await invalidateAnew(queryClient, { queryKey: KEY });

    expect(queryFn).toHaveBeenCalledTimes(2);
  });
});
