import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import {
  children,
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  untrack,
} from 'solid-js';

export type TransitionListProps<T> = {
  /** Items to render. */
  each: readonly T[];
  /** Stable identity of an item; defaults to the item itself. */
  getKey?: (item: T) => unknown;
  /**
   * Class prefix. The element gets `{name}-enter` just before it appears and
   * `{name}-exit-to` plus `{name}-exit-active` while it leaves. The element
   * itself must carry the `transition` styles.
   */
  name: string;
  fallback?: JSX.Element;
  /** Renders one item; must return a single element. */
  children: (item: Accessor<T>) => JSX.Element;
};

type Entry<T> = {
  key: unknown;
  item: Accessor<T>;
  exiting: Accessor<boolean>;
  animateIn: boolean;
};

const EXIT_FALLBACK_MARGIN_MS = 50;

const parseTimes = (value: string): number[] =>
  value.split(',').map((part) => {
    const time = Number.parseFloat(part);

    if (Number.isNaN(time)) {
      return 0;
    }

    return part.trim().endsWith('ms') ? time : time * 1000;
  });

const getTransitionTime = (element: Element): number => {
  const style = getComputedStyle(element);
  const durations = parseTimes(style.transitionDuration);
  const delays = parseTimes(style.transitionDelay);
  return Math.max(
    0,
    ...durations.map(
      (duration, i) => duration + (delays[i % delays.length] ?? 0),
    ),
  );
};

const exitClasses = (name: string) => [
  `${name}-exit-active`,
  `${name}-exit-to`,
];

const playEnter = (element: HTMLElement, name: string) => {
  const enterClass = `${name}-enter`;

  element.classList.add(enterClass);
  // Commit the start state so removing the class runs the transition.
  element.getBoundingClientRect();
  element.classList.remove(enterClass);
};

/** Starts the exit; `finish` runs once. Returns a cleanup that cancels the wait. */
const playExit = (
  element: HTMLElement,
  name: string,
  finish: () => void,
): (() => void) => {
  element.classList.add(...exitClasses(name));

  const time = getTransitionTime(element);

  if (time === 0) {
    finish();
    return () => undefined;
  }

  let done = false;

  const finishOnce = () => {
    if (!done) {
      done = true;
      finish();
    }
  };

  const onEnd = (event: Event) => {
    if (event.target === element) {
      finishOnce();
    }
  };

  element.addEventListener('transitionend', onEnd);
  const timer = setTimeout(finishOnce, time + EXIT_FALLBACK_MARGIN_MS);

  return () => {
    element.removeEventListener('transitionend', onEnd);
    clearTimeout(timer);
  };
};

/**
 * Animates items entering and leaving a list: a removed item stays in the DOM
 * until its exit transition ends.
 */
export const TransitionList = <T,>(props: TransitionListProps<T>) => {
  const keyOf = (item: T) => (props.getKey ? props.getKey(item) : item);

  const latest = createMemo(
    () => new Map(props.each.map((item) => [keyOf(item), item])),
  );

  const finished = new Set<Entry<T>>();
  const [finishedVersion, setFinishedVersion] = createSignal(0);
  let initial = true;
  onSettled(() => {
    initial = false;
  });

  const createEntry = (key: unknown): Entry<T> => {
    // Kept so a leaving item still renders its last data.
    const seen: { value?: T } = {};

    return {
      key,
      item: () => {
        const current = latest().get(key);

        if (current !== undefined) {
          seen.value = current;
        }

        return seen.value as T;
      },
      exiting: () => !latest().has(key),
      animateIn: !initial,
    };
  };

  const entries = createMemo<Entry<T>[]>((prev = []) => {
    finishedVersion();
    const byKey = new Map(prev.map((entry) => [entry.key, entry]));
    const result = props.each.map(
      (item) => byKey.get(keyOf(item)) ?? createEntry(keyOf(item)),
    );
    const kept = new Set(result);

    // Leaving entries stay where they were, after their surviving neighbour.
    let anchor = -1;

    for (const entry of prev) {
      if (kept.has(entry)) {
        // A returned item must be able to leave again.
        finished.delete(entry);
        anchor = result.indexOf(entry);
      } else if (!finished.has(entry)) {
        result.splice(anchor + 1, 0, entry);
        anchor += 1;
      }
    }

    const present = new Set(prev);

    for (const entry of finished) {
      if (!present.has(entry)) {
        finished.delete(entry);
      }
    }

    return result;
  });

  const renderEntry = (entry: Entry<T>) => {
    const resolved = children(() => props.children(entry.item));
    // `children` is lazy: read only untracked, it is disposed on the next
    // flush and a later read renders a new, detached element. This eager memo
    // keeps it observed, so the element stays the one in the DOM.
    const element = createMemo(() =>
      resolved
        .toArray()
        .find((node): node is HTMLElement => node instanceof HTMLElement),
    );

    onSettled(() => {
      const current = untrack(element);

      if (entry.animateIn && current) {
        playEnter(current, props.name);
      }
    });

    // A memo, so the effect reruns only when the flag flips, not on each list change.
    const exiting = createMemo(entry.exiting);

    createEffect(
      () => ({ isExiting: exiting(), element: element() }),
      ({ isExiting, element }) => {
        if (!element) {
          return undefined;
        }

        if (!isExiting) {
          // The item came back while it was leaving.
          element.classList.remove(...exitClasses(props.name));
          return undefined;
        }

        const finish = () => {
          finished.add(entry);
          setFinishedVersion((version) => version + 1);
        };

        return playExit(element, props.name, finish);
      },
      { defer: true },
    );

    return <>{resolved()}</>;
  };

  return (
    <For each={entries()} fallback={props.fallback}>
      {renderEntry}
    </For>
  );
};
