import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createSignal, Errored, flush, Loading } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred, type Deferred } from '@/test/deferred';
import { waitForText } from '@/test/waitUntil';

import { useQuery } from '../useQuery';

const disposers: (() => void)[] = [];

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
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

describe('useQuery', () => {
  it('should_show_a_cache_write_when_a_refetch_is_in_flight', async () => {
    const client = newClient();
    const { answers, queryFn } = answered();
    const container = mount(() => {
      const query = useQuery(() => ({ queryKey: ['n'], queryFn }));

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

  it('should_keep_the_data_when_a_refetch_runs_and_fails', async () => {
    const { answers, queryFn } = answered();
    let refetch!: () => unknown;
    const container = mount(() => {
      const query = useQuery(() => ({ queryKey: ['n'], queryFn }));
      refetch = () => query.refetch();

      return (
        <p>
          data:{query.data} fetching:{String(query.isFetching)} failed:
          {String(query.isRefetchError)}
        </p>
      );
    });

    answers[0]!.resolve(1);
    await waitForText(container, 'data:1 fetching:false');

    void refetch();
    await waitForText(container, 'data:1 fetching:true');

    answers[1]!.reject(new Error('failed'));
    await waitForText(container, 'data:1 fetching:false failed:true');
    expect(container.textContent).not.toContain('errored');
  });

  it('should_throw_to_the_error_boundary_when_a_load_fails_with_no_data', async () => {
    // The boundary reports what it caught to the console.
    const reported = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { answers, queryFn } = answered();
    const container = mount(() => {
      const query = useQuery(() => ({ queryKey: ['n'], queryFn }));

      return <p>data:{query.data}</p>;
    });

    const failure = new Error('failed');

    answers[0]!.reject(failure);
    await waitForText(container, 'errored');
    expect(container.textContent).not.toContain('data:');
    expect(reported).toHaveBeenCalledWith(failure);
  });

  it('should_wait_until_enabled_when_disabled_with_nothing_cached', async () => {
    const { answers, queryFn } = answered();
    const [enabled, setEnabled] = createSignal(false);
    const container = mount(() => {
      const query = useQuery(() => ({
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
