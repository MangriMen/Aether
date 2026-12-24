import { useQuery } from '@tanstack/solid-query';
import { flush, type Accessor } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitForText } from '@/test/waitUntil';

import { QueryBoundary } from '../QueryBoundary';

const { mount } = setupQueryTest();

const queryFn = vi.fn<() => Promise<number>>();
const calls = deferredCalls(queryFn);

/** A view of one query under the boundary; each call of the query waits for the test's answer. */
const mountBoundary = () => {
  let refetch!: () => unknown;

  const View = () => {
    const query = useQuery(() => ({ queryKey: ['n'], queryFn }));
    refetch = () => query.refetch();

    return (
      <QueryBoundary query={query} fallback={<p>loading</p>}>
        {(data: Accessor<number>) => <p>data:{data()}</p>}
      </QueryBoundary>
    );
  };

  const { client, container } = mount(() => <View />);

  return { client, container, refetch: () => refetch() };
};

describe('QueryBoundary', () => {
  it('shows the fallback until the first answer', async () => {
    const { container } = mountBoundary();

    expect(container.textContent).toBe('loading');

    await calls.answer(0, 1);
    await waitForText(container, 'data:1');
    expect(container.textContent).toBe('data:1');
  });

  it('shows an error when the first load fails, and loads again on retry', async () => {
    const { container } = mountBoundary();

    await calls.fail(0);
    await waitForText(container, 'Retry');
    expect(alert(container)).not.toBeNull();

    retryButton(container).click();
    await calls.answer(1, 2);
    await waitForText(container, 'data:2');
    expect(alert(container)).toBeNull();
  });

  it('keeps the children when a refetch fails', async () => {
    const { client, container, refetch } = mountBoundary();

    await calls.answer(0, 1);
    await waitForText(container, 'data:1');

    void refetch();
    await calls.fail(1);
    await expect.poll(() => client.getQueryState(['n'])?.status).toBe('error');
    // The observers hear of it a macrotask later.
    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();

    expect(container.textContent).toBe('data:1');
    expect(alert(container)).toBeNull();
  });
});
