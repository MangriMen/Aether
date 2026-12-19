/* eslint-disable solid/reactivity -- reads happen outside a tracked scope on purpose */
import { createMemo, createRoot, createSignal } from 'solid-js';
import { describe, expect, it } from 'vitest';

import { createVirtualizer } from '../createVirtualizer';

const ROW = 20;
const VIEWPORT = 100;

const viewport = () => ({
  scroll: document.createElement('div'),
  // The test viewport has no layout, so its size is given directly.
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
});

describe('createVirtualizer', () => {
  it('lists the rows in view and the total size of all of them', () => {
    createRoot((dispose) => {
      const { scroll, observeElementRect, observeElementOffset } = viewport();
      const virtualizer = createVirtualizer({
        count: 50,
        overscan: 0,
        getScrollElement: () => scroll,
        estimateSize: () => ROW,
        observeElementRect,
        observeElementOffset,
      });

      expect(virtualizer.getTotalSize()).toBe(50 * ROW);
      expect(virtualizer.getVirtualItems().map((item) => item.index)).toEqual([
        0, 1, 2, 3, 4,
      ]);
      dispose();
    });
  });

  it('follows a reactive count', () => {
    createRoot((dispose) => {
      const { scroll, observeElementRect, observeElementOffset } = viewport();
      const [count, setCount] = createSignal(2);
      const virtualizer = createVirtualizer({
        get count() {
          return count();
        },
        overscan: 0,
        getScrollElement: () => scroll,
        estimateSize: () => ROW,
        observeElementRect,
        observeElementOffset,
      });
      const total = createMemo(() => virtualizer.getTotalSize());
      const indexes = createMemo(() =>
        virtualizer.getVirtualItems().map((item) => item.index),
      );

      expect(total()).toBe(2 * ROW);
      expect(indexes()).toEqual([0, 1]);

      setCount(40);

      expect(total()).toBe(40 * ROW);
      expect(indexes()).toHaveLength(VIEWPORT / ROW);

      setCount(0);

      expect(total()).toBe(0);
      expect(indexes()).toEqual([]);
      dispose();
    });
  });

  it('keeps a row that stays in view as the same object', () => {
    createRoot((dispose) => {
      const { scroll, observeElementRect, observeElementOffset } = viewport();
      const [count, setCount] = createSignal(10);
      const virtualizer = createVirtualizer({
        get count() {
          return count();
        },
        overscan: 0,
        getScrollElement: () => scroll,
        estimateSize: () => ROW,
        observeElementRect,
        observeElementOffset,
      });
      const first = virtualizer.getVirtualItems()[0];

      setCount(20);

      expect(virtualizer.getVirtualItems()[0]).toBe(first);
      dispose();
    });
  });
});
