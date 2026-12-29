import { areAnimationsDisabled } from '../../utils';

const GLIDE_MS = 120;
/** Between centres. Further than this the content would fly across the screen. */
export const GLIDE_REACH_PX = 160;
/** As long as Kobalte opens the next tooltip without a delay. */
export const GLIDE_WARM_MS = 300;

/** Content of one kind moves only from content of the same kind. */
export type GlideGroup = 'tooltip' | 'card';

type Point = { x: number; y: number };

/** A place, and the move that may still be bringing the content to it. */
type Shown = Point & {
  goneAt?: number;
  move?: Point & { animation: Animation | undefined };
};

const lastShown: Partial<Record<GlideGroup, Shown>> = {};

// Where it is seen now: short of its place while the move to it is still running.
const onScreen = ({ x, y, move }: Shown): Point => {
  const progress = move?.animation?.effect?.getComputedTiming().progress;

  if (!move || typeof progress !== 'number') {
    return { x, y };
  }

  return { x: x + move.x * (1 - progress), y: y + move.y * (1 - progress) };
};

const centre = (element: HTMLElement): Point => {
  const rect = element.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

/**
 * Moves content that has just appeared from the place of the one before it,
 * if that one was close and recent. Returns what to call when this one goes.
 */
export const glideIn = (element: HTMLElement, group: GlideGroup) => {
  let shown: Shown | undefined;

  // A frame later: the content has its place by then and is not painted yet.
  const frame = requestAnimationFrame(() => {
    const previous = lastShown[group];
    const from =
      previous &&
      (previous.goneAt === undefined ||
        performance.now() - previous.goneAt <= GLIDE_WARM_MS)
        ? previous
        : undefined;

    // The fade of a first appearance is what blinks between neighbours. It goes
    // before measuring, because it also shrinks the box.
    if (from) {
      element.style.animation = 'none';
    }

    shown = centre(element);
    lastShown[group] = shown;

    if (!from) {
      return;
    }

    // Between the places, not what is seen: a lagging move must not look out of reach.
    if (Math.hypot(from.x - shown.x, from.y - shown.y) > GLIDE_REACH_PX) {
      element.style.animation = '';
      return;
    }

    if (!areAnimationsDisabled()) {
      const seen = onScreen(from);
      const x = seen.x - shown.x;
      const y = seen.y - shown.y;
      const animation = element.animate?.(
        [{ translate: `${x}px ${y}px` }, { translate: '0 0' }],
        { duration: GLIDE_MS, easing: 'ease-out' },
      );
      shown.move = { x, y, animation };
    }
  });

  return () => {
    cancelAnimationFrame(frame);

    if (shown) {
      // Numbers only from here: the animation would keep the gone content in memory.
      Object.assign(shown, onScreen(shown), {
        move: undefined,
        goneAt: performance.now(),
      });
    }
  };
};
