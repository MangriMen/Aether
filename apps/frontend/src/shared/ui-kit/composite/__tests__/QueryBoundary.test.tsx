import { useQuery } from '@tanstack/solid-query';
import { flush, type Accessor } from 'solid-js';
import { describe, expect, it } from 'vitest';

import { deferred, type Deferred } from '@/test/deferred';
import { alert, retryButton, setupQueryTest } from '@/test/queryTest';
import { waitForText } from '@/test/waitUntil';

import { QueryBoundary } from '../QueryBoundary';

const { mount } = setupQueryTest();

/** A view of one query under the boundary; each call of the query waits for the test's answer. */
const mountBoundary = () => {
  const answers: Deferred<number>[] = [];
  let refetch!: () => unknown;

  const View = () => {
    const query = useQuery(() => ({
      queryKey: ['n'],
      queryFn: () => {
        const answer = deferred<number>();

        answers.push(answer);

        return answer.promise;
      },
    }));
    refetch = () => query.refetch();

    return (
      <QueryBoundary query={query} fallback={<p>loading</p>}>
        {(data: Accessor<number>) => <p>data:{data()}</p>}
      </QueryBoundary>
    );
  };

  const { client, container } = mount(() => <View />);

  return { answers, client, container, refetch: () => refetch() };
};

describe('QueryBoundary', () => {
  it('shows the fallback until the first answer', async () => {
    const { answers, container } = mountBoundary();

    expect(container.textContent).toBe('loading');

    answers[0]!.resolve(1);
    await waitForText(container, 'data:1');
    expect(container.textContent).toBe('data:1');
  });

  it('shows an error when the first load fails, and loads again on retry', async () => {
    const { answers, container } = mountBoundary();

    answers[0]!.reject(new Error('failed'));
    await waitForText(container, 'Retry');
    expect(alert(container)).not.toBeNull();

    retryButton(container).click();
    await expect.poll(() => answers.length).toBe(2);
    answers[1]!.resolve(2);
    await waitForText(container, 'data:2');
    expect(alert(container)).toBeNull();
  });

  it('keeps the children when a refetch fails', async () => {
    const { answers, client, container, refetch } = mountBoundary();

    answers[0]!.resolve(1);
    await waitForText(container, 'data:1');

    void refetch();
    await expect.poll(() => answers.length).toBe(2);
    answers[1]!.reject(new Error('failed'));
    await expect.poll(() => client.getQueryState(['n'])?.status).toBe('error');
    // The observers hear of it a macrotask later.
    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();

    expect(container.textContent).toBe('data:1');
    expect(alert(container)).toBeNull();
  });
});
