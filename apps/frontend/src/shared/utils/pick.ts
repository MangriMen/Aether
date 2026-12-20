import { untrack } from 'solid-js';

/**
 * Reactive counterpart of `omit` from solid-js: a view of `props` that keeps only `keys`.
 * Each key reads through to `props`, so the view stays reactive. Keys absent from `props`
 * are left out: Solid 2 spreads and `merge` treat an explicit `undefined` as a value that
 * overrides defaults. Which keys are present is decided once, untracked.
 */
export function pick<T extends object, K extends keyof T>(
  props: T,
  keys: readonly K[],
): Pick<T, K> {
  const view = {} as Pick<T, K>;

  for (const key of keys) {
    if (!untrack(() => key in props)) {
      continue;
    }

    Object.defineProperty(view, key, {
      enumerable: true,
      get: () => props[key],
    });
  }

  return view;
}
