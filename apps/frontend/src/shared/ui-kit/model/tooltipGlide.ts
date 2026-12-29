import { areAnimationsDisabled } from '../../utils';

const GLIDE_MS = 120;
/** Between centres. Further than this the tooltip would fly across the screen. */
export const GLIDE_REACH_PX = 160;
/** As long as Kobalte opens the next tooltip without a delay. */
export const GLIDE_WARM_MS = 300;

type Shown = { x: number; y: number; goneAt?: number };

let previous: Shown | undefined;

const centre = (element: HTMLElement): Shown => {
  const rect = element.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

/**
 * Moves a tooltip that has just appeared from the place of the one before it,
 * if that one was close and recent. Returns what to call when this one goes.
 */
export const glideIn = (element: HTMLElement) => {
  let shown: Shown | undefined;

  // A frame later: the tooltip has its place by then and is not painted yet.
  const frame = requestAnimationFrame(() => {
    const isWarm =
      previous &&
      (previous.goneAt === undefined ||
        performance.now() - previous.goneAt <= GLIDE_WARM_MS);
    const from = isWarm ? previous : undefined;

    // The fade of a first appearance is what blinks between neighbours. It goes
    // before measuring, because it also shrinks the box.
    if (from) {
      element.style.animation = 'none';
    }

    shown = centre(element);
    previous = shown;

    if (!from) {
      return;
    }

    const x = from.x - shown.x;
    const y = from.y - shown.y;

    if (Math.hypot(x, y) > GLIDE_REACH_PX) {
      element.style.animation = '';
      return;
    }

    if (!areAnimationsDisabled()) {
      element.animate?.(
        [{ translate: `${x}px ${y}px` }, { translate: '0 0' }],
        { duration: GLIDE_MS, easing: 'ease-out' },
      );
    }
  });

  return () => {
    cancelAnimationFrame(frame);

    if (shown) {
      shown.goneAt = performance.now();
    }
  };
};
