import { flush } from 'solid-js';

import { areAnimationsDisabled } from '@/shared/utils';

/** Marks the block of a card in the grid; a hidden one has `hidden` on it. */
export const CARD_SLOT_ATTRIBUTE = 'data-card-slot';

const EASING = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
/** `--transition-duration-move` of app.css. */
const MOVE_DURATION = 420;
const APPEAR_DURATION = 240;
/** A card from far down the list is not to fly across the whole of it. */
const MAX_SHIFT = 600;

/** Makes a change of the list seen: cards that stay slide to their places, new ones fade in. */
export const useCardFlip = (
  getGrid: () => HTMLElement | undefined,
  /** What scrolls the grid: what is under its edge is not seen. */
  getViewport: () => HTMLElement | undefined,
) => {
  const slots = () => [
    ...(getGrid()?.querySelectorAll<HTMLElement>(
      `[${CARD_SLOT_ATTRIBUTE}]:not([hidden])`,
    ) ?? []),
  ];

  return (change: () => void) => {
    const grid = getGrid();

    if (!grid || areAnimationsDisabled()) {
      change();
      return;
    }

    const before = new Map(
      slots().map((slot) => [slot, slot.getBoundingClientRect()]),
    );

    change();
    // The places after the change are needed now.
    flush();

    const { bottom } = (getViewport() ?? grid).getBoundingClientRect();

    // All places are read before the first animation: one would have them counted anew.
    const after = slots().map(
      (slot) => [slot, slot.getBoundingClientRect()] as const,
    );

    for (const [slot, is] of after) {
      const was = before.get(slot);

      // Out of sight before and after: nothing to see.
      if (is.top > bottom && (!was || was.top > bottom)) {
        continue;
      }

      if (!was) {
        slot.animate?.(
          [
            { opacity: 0, scale: 0.94 },
            { opacity: 1, scale: 1 },
          ],
          { duration: APPEAR_DURATION, easing: EASING },
        );
        continue;
      }

      const x = was.left - is.left;
      const y = Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, was.top - is.top));

      if (Math.abs(x) + Math.abs(y) > 1) {
        slot.animate?.([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], {
          duration: MOVE_DURATION,
          easing: EASING,
        });
      }
    }
  };
};
