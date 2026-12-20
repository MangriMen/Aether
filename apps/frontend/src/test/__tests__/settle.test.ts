import { createEffect, createRoot, createSignal } from 'solid-js';
import { describe, expect, it } from 'vitest';

import { settle } from '../settle';

describe('settle', () => {
  it('returns undefined', () => {
    expect(settle()).toBeUndefined();
  });

  it('does not throw outside a reactive owner', () => {
    expect(() => settle()).not.toThrow();
  });

  it('exposes the new signal value after a write', () => {
    const [value, setValue] = createSignal(1);

    setValue(2);
    settle();

    // eslint-disable-next-line solid/reactivity
    expect(value()).toBe(2);
  });

  it('is idempotent and does not rerun effects', () => {
    let runs = 0;
    const { setValue, dispose } = createRoot((dispose) => {
      const [value, setValue] = createSignal(1);
      createEffect(value, () => {
        runs += 1;
      });
      return { setValue, dispose };
    });
    settle();
    expect(runs).toBe(1);

    setValue(2);
    settle();
    settle();
    settle();

    expect(runs).toBe(2);
    dispose();
  });
});
