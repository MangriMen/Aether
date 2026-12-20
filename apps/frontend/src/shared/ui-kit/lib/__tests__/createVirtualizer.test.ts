/* eslint-disable solid/reactivity -- reads happen outside a tracked scope on purpose */
import type { Virtualizer } from '@tanstack/virtual-core';

import { createMemo, createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { createVirtualizer } from '../createVirtualizer';

const ROW = 20;
const VIEWPORT = 100;

// The test viewport has no layout, so its size and offset are given directly.
const observers = {
  observeElementRect: (
    _instance: unknown,
    cb: (rect: { width: number; height: number }) => void,
  ) => {
    cb({ width: 100, height: VIEWPORT });

    return () => {};
  },
  observeElementOffset: (
    _instance: unknown,
    cb: (offset: number, isScrolling: boolean) => void,
  ) => {
    cb(0, false);

    return () => {};
  },
};

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

// Solid 2 forbids writes inside the root body (an owned scope), and the
// virtualizer mounts in `onSettled`, so build under a root, then flush.
const make = <T>(
  count: () => number,
  read: (v: Virtualizer<HTMLDivElement, Element>) => T,
): T => {
  const scroll = document.createElement('div');
  const result = createRoot((d) => {
    dispose = d;
    const virtualizer = createVirtualizer({
      get count() {
        return count();
      },
      overscan: 0,
      getScrollElement: () => scroll,
      estimateSize: () => ROW,
      ...observers,
    });
    return read(virtualizer);
  });
  flush();
  return result;
};

describe('createVirtualizer', () => {
  it('lists the rows in view and the total size of all of them', () => {
    const virtualizer = make(
      () => 50,
      (v) => v,
    );

    expect(virtualizer.getTotalSize()).toBe(50 * ROW);
    expect(virtualizer.getVirtualItems().map((item) => item.index)).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });

  it('follows a reactive count', () => {
    const [count, setCount] = createSignal(2);
    const { total, indexes } = make(count, (virtualizer) => ({
      total: createMemo(() => virtualizer.getTotalSize()),
      indexes: createMemo(() =>
        virtualizer.getVirtualItems().map((item) => item.index),
      ),
    }));

    expect(total()).toBe(2 * ROW);
    expect(indexes()).toEqual([0, 1]);

    setCount(40);
    flush();

    expect(total()).toBe(40 * ROW);
    expect(indexes()).toHaveLength(VIEWPORT / ROW);

    setCount(0);
    flush();

    expect(total()).toBe(0);
    expect(indexes()).toEqual([]);
  });

  it('keeps a row that stays in view as the same object', () => {
    const [count, setCount] = createSignal(10);
    const virtualizer = make(count, (v) => v);
    const first = virtualizer.getVirtualItems()[0];

    setCount(20);
    flush();

    expect(first).toBeDefined();
    expect(virtualizer.getVirtualItems()[0]).toBe(first);
  });
});
