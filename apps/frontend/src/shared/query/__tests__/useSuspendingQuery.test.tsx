import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush, Loading } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred, type Deferred } from '../../../test/deferred';
import { useSuspendingQuery } from '../useSuspendingQuery';

const disposers: (() => void)[] = [];

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
});

/** Waits for the text, flushing the pending updates on each try. */
const waitForText = (container: HTMLElement, text: string) =>
  vi.waitFor(() => {
    flush();
    expect(container.textContent).toContain(text);
  });

describe('useSuspendingQuery', () => {
  it('shows a cache write made while a refetch is in flight', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const answers: Deferred<number>[] = [];

    const queryFn = () => {
      const answer = deferred<number>();

      answers.push(answer);

      return answer.promise;
    };

    const Body = () => {
      const query = useSuspendingQuery(() => ({ queryKey: ['n'], queryFn }));

      return <p>data:{query.data}</p>;
    };

    const container = document.createElement('div');
    document.body.append(container);
    disposers.push(
      render(
        () => (
          <QueryClientProvider client={client}>
            <Loading fallback={<p>fallback</p>}>
              <Body />
            </Loading>
          </QueryClientProvider>
        ),
        container,
      ),
    );
    flush();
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
});
