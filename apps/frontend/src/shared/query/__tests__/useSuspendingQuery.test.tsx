import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createSignal, Errored, flush, Loading } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred, type Deferred } from '../../../test/deferred';
import { waitForText } from '../../../test/waitUntil';
import { useSuspendingQuery } from '../useSuspendingQuery';

const disposers: (() => void)[] = [];

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
});

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** A query function whose every call waits for an answer the test gives. */
const answered = () => {
  const answers: Deferred<number>[] = [];

  const queryFn = () => {
    const answer = deferred<number>();

    answers.push(answer);

    return answer.promise;
  };

  return { answers, queryFn };
};

/** Mounts `Body` under an error boundary and a loading boundary, both with visible fallbacks. */
const mount = (Body: () => JSX.Element, client = newClient()) => {
  const container = document.createElement('div');

  document.body.append(container);
  disposers.push(
    render(
      () => (
        <QueryClientProvider client={client}>
          <Errored fallback={<p>errored</p>}>
            <Loading fallback={<p>fallback</p>}>
              <Body />
            </Loading>
          </Errored>
        </QueryClientProvider>
      ),
      container,
    ),
  );
  flush();

  return container;
};

describe('useSuspendingQuery', () => {
  it('shows a cache write made while a refetch is in flight', async () => {
    const client = newClient();
    const { answers, queryFn } = answered();
    const container = mount(() => {
      const query = useSuspendingQuery(() => ({ queryKey: ['n'], queryFn }));

      return <p>data:{query.data}</p>;
    }, client);

    expect(container.textContent).toBe('fallback');

    answers[0]!.resolve(1);
    await waitForText(container, 'data:1');

    void client.refetchQueries({ queryKey: ['n'] });
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    client.setQueryData(['n'], 5);
    await waitForText(container, 'data:5');

    answers[1]!.resolve(2);
    await waitForText(container, 'data:2');
  });

  it('throws an error with no data to the error boundary', async () => {
    const { answers, queryFn } = answered();
    const container = mount(() => {
      const query = useSuspendingQuery(() => ({ queryKey: ['n'], queryFn }));

      return <p>data:{query.data}</p>;
    });

    answers[0]!.reject(new Error('failed'));
    await waitForText(container, 'errored');
    expect(container.textContent).not.toContain('data:');
  });

  it('waits while disabled with nothing cached, and loads once enabled', async () => {
    const { answers, queryFn } = answered();
    const [enabled, setEnabled] = createSignal(false);
    const container = mount(() => {
      const query = useSuspendingQuery(() => ({
        queryKey: ['n'],
        queryFn,
        enabled: enabled(),
      }));

      return <p>data:{query.data}</p>;
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();
    expect(container.textContent).toBe('fallback');
    expect(answers).toHaveLength(0);

    setEnabled(true);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]!.resolve(1);
    await waitForText(container, 'data:1');
  });
});
