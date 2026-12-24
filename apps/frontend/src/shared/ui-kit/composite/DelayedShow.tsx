import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { createEffect, createSignal, Show, untrack, omit } from 'solid-js';

// The non-keyed `Show` props.
type ShowProps<T> = {
  when: T | undefined | null | false;
  keyed?: false;
  fallback?: JSX.Element;
  children: JSX.Element | ((item: Accessor<NonNullable<T>>) => JSX.Element);
};

type DelayedShowProps<T> = ShowProps<T> & {
  /** Time in ms the children stay after `when` turns falsy, before the fallback. Default: 200. */
  delay?: number;
};

/**
 * A `Show` that is slow to leave: a value that is gone only briefly does not flash the fallback.
 * A `when` that is falsy from the start shows the fallback at once; to delay a skeleton of a
 * first load, use `createDelayedFlag`.
 */
export const DelayedShow = <T,>(props: DelayedShowProps<T>) => {
  const others = omit(props, 'when', 'fallback', 'delay', 'children');

  const [delayedWhen, setDelayedWhen] = createSignal<
    T | undefined | null | false
    // Seeded through a compute: `T` may be a function, which as a plain initial value would make
    // a derived signal. Untracked, so the seed does not follow `when` past the delay.
  >(() => untrack(() => props.when));

  createEffect(
    () => [props.when, props.delay ?? 200] as const,
    ([currentWhen, delay]) => {
      if (currentWhen) {
        setDelayedWhen(() => currentWhen);
        return undefined;
      }

      const timeout = setTimeout(() => {
        setDelayedWhen(() => currentWhen);
      }, delay);

      return () => clearTimeout(timeout);
    },
  );

  return (
    <Show when={delayedWhen()} fallback={props.fallback} {...others}>
      {
        // `Show` checks a render callback's arity with a conditional type that stays unresolved
        // for a generic `T`; the children are `Show`'s own, so they pass through as they are.
        props.children as JSX.Element
      }
    </Show>
  );
};
