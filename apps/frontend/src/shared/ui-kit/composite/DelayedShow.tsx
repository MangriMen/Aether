import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import {
  createEffect,
  createSignal,
  merge,
  Show,
  untrack,
  omit,
} from 'solid-js';

type RequiredParameter<T> = T extends () => unknown ? never : T;
type ShowProps<
  T,
  TRenderFunction extends (item: Accessor<NonNullable<T>>) => JSX.Element,
> = {
  when: T | undefined | null | false;
  keyed?: false;
  fallback?: JSX.Element;
  children?: JSX.Element | RequiredParameter<TRenderFunction>;
};

type DelayedShowProps<
  T,
  TRenderFunction extends (item: Accessor<NonNullable<T>>) => JSX.Element,
> = ShowProps<T, TRenderFunction> & {
  // Time in ms to wait before showing fallback. Nothing is rendered during the delay. Default: 200.
  delay?: number;
};

export const DelayedShow = <
  T,
  TRenderFunction extends (item: Accessor<NonNullable<T>>) => JSX.Element,
>(
  props: DelayedShowProps<T, TRenderFunction>,
) => {
  const merged = merge({ delay: 200 }, props);
  const others = omit(merged, 'when', 'fallback', 'delay', 'children');

  const [delayedWhen, setDelayedWhen] = createSignal<
    T | undefined | null | false
  >(untrack(() => merged.when));

  createEffect(
    () => [merged.when, merged.delay] as const,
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
    <Show when={delayedWhen()} fallback={merged.fallback} {...others}>
      {merged.children}
    </Show>
  );
};
