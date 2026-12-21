import type { JSX } from '@solidjs/web';

import { Errored, Loading, Show, type Accessor } from 'solid-js';

import { LoadError, type LoadErrorProps } from './LoadError';

/** The part of a suspending query that the boundary reads. */
export type QueryBoundaryQuery<T = unknown> = {
  readonly data: T | undefined;
  readonly isFetching: boolean;
  refetch: () => unknown;
};

export type QueryBoundaryProps<T> = {
  query: QueryBoundaryQuery<T>;
  /** Shown until the first answer. */
  fallback?: JSX.Element;
  errorMessage?: string;
  retryLabel?: string;
  errorVariant?: LoadErrorProps['variant'];
  errorClass?: string;
  /**
   * Rendered once the query has data. A function gets the data, never undefined: pass it
   * down as props rather than observe the query again below (see `useSuspendingQuery`).
   */
  children: JSX.Element | ((data: Accessor<T>) => JSX.Element);
};

/**
 * The boundary of a suspending query: `fallback` until the first answer, a `LoadError`
 * with a retry if it fails with no data to show, the children once there is data.
 * A refetch keeps the children; its failure with data to show keeps them too.
 */
export const QueryBoundary = <T,>(props: QueryBoundaryProps<T>) => {
  // Rendered only under the `Show` below, so the data is there when the children read it.
  const data = () => props.query.data as T;

  const children = () => {
    const content = props.children;

    // As `Show` tells them: a render function takes the data; a child that is itself a
    // function (a component's accessor) takes nothing.
    if (typeof content === 'function' && content.length > 0) {
      return (content as (data: Accessor<T>) => JSX.Element)(data);
    }

    return content as JSX.Element;
  };

  return (
    <Errored
      fallback={(_, reset) => (
        <LoadError
          variant={props.errorVariant}
          class={props.errorClass}
          message={props.errorMessage}
          retryLabel={props.retryLabel}
          retrying={props.query.isFetching}
          onRetry={() => {
            void props.query.refetch();
            reset();
          }}
        />
      )}
    >
      <Loading fallback={props.fallback}>
        {/* Kobalte reads props untracked, and an untracked pending read fails instead of
          waiting: nothing below renders before the data is there. */}
        <Show when={props.query.data !== undefined}>{children()}</Show>
      </Loading>
    </Errored>
  );
};
