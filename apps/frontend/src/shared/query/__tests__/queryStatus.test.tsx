import { render } from '@solidjs/web';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/solid-query';
import { flush, Loading } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { isQueryFetching, isQueryLoading } from '../queryStatus';

const disposers: (() => void)[] = [];

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
});

/** Shows what the helpers say of one query, inside a loading boundary with a visible fallback. */
const mount = (options: {
  enabled: boolean;
  queryFn: () => Promise<number>;
}) => {
  const container = document.createElement('div');
  document.body.append(container);

  disposers.push(
    render(
      () => (
        <QueryClientProvider client={new QueryClient()}>
          <Loading fallback={<p>fallback</p>}>
            {(() => {
              const query = useQuery(() => ({
                queryKey: ['status'],
                ...options,
              }));

              return (
                <p>
                  fetching:{String(isQueryFetching(query))} loading:
                  {String(isQueryLoading(query))}
                </p>
              );
            })()}
          </Loading>
        </QueryClientProvider>
      ),
      container,
    ),
  );
  flush();

  return container;
};

describe('isQueryFetching and isQueryLoading', () => {
  it('should_show_the_content_and_not_the_fallback_for_a_disabled_query', () => {
    const container = mount({
      enabled: false,
      queryFn: () => Promise.resolve(1),
    });

    expect(container.textContent).not.toContain('fallback');
    expect(container.textContent).toContain('fetching:false');
    expect(container.textContent).toContain('loading:false');
  });

  it('should_say_true_for_an_enabled_query_while_it_fetches', () => {
    const container = mount({
      enabled: true,
      queryFn: () => new Promise<number>(() => {}),
    });

    expect(container.textContent).toContain('fetching:true');
    expect(container.textContent).toContain('loading:true');
  });
});
