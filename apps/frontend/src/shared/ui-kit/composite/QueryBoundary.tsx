import type { JSX } from '@solidjs/web';

import { Errored, Loading, Show } from 'solid-js';

import { LoadError, type LoadErrorProps } from './LoadError';

/** The part of a suspending query that the boundary reads. */
export type QueryBoundaryQuery = {
  readonly data: unknown;
  readonly isFetching: boolean;
  refetch: () => unknown;
};

export type QueryBoundaryProps = {
  query: QueryBoundaryQuery;
  /** Shown until the first answer. */
  fallback?: JSX.Element;
  errorMessage?: string;
  retryLabel?: string;
  errorVariant?: LoadErrorProps['variant'];
  errorClass?: string;
  /** Rendered once the query has data; they may read it. */
  children: JSX.Element;
};

/**
 * The boundary of a suspending query: `fallback` until the first answer, a `LoadError`
 * with a retry if it fails with no data to show, the children once there is data.
 * A refetch keeps the children; its failure with data to show keeps them too.
 */
export const QueryBoundary = (props: QueryBoundaryProps) => (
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
      <Show when={props.query.data !== undefined}>{props.children}</Show>
    </Loading>
  </Errored>
);
