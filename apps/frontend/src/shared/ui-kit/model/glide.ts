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

// Of the box around the content: the first appearance scales the content itself.
const centre = (element: HTMLElement): Point => {
  const rect = element.parentElement!.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

const appear = (element: HTMLElement, group: GlideGroup): Shown => {
  const previous = lastShown[group];
  const from =
    previous &&
    (previous.goneAt === undefined ||
      performance.now() - previous.goneAt <= GLIDE_WARM_MS)
      ? previous
      : undefined;
  const shown: Shown = centre(element);
  lastShown[group] = shown;

  // Between the places, not what is seen: a lagging move must not look out of reach.
  const isNear =
    from && Math.hypot(from.x - shown.x, from.y - shown.y) <= GLIDE_REACH_PX;
  // The fade of a first appearance is what blinks between neighbours.
  element.style.animation = isNear ? 'none' : '';

  if (isNear && !areAnimationsDisabled()) {
    const seen = onScreen(from);
    const x = seen.x - shown.x;
    const y = seen.y - shown.y;
    const animation = element.animate?.(
      [{ translate: `${x}px ${y}px` }, { translate: '0 0' }],
      { duration: GLIDE_MS, easing: 'ease-out' },
    );
    shown.move = { x, y, animation };
  }

  return shown;
};

/**
 * Moves content that has just appeared from the place of the one before it,
 * if that one was close and recent. Returns what to call when this one is removed.
 */
export const glideIn = (element: HTMLElement, group: GlideGroup) => {
  let shown: Shown | undefined;
  let frame = 0;

  const enter = () => {
    // A frame later: the content has its place by then and is not painted yet.
    frame = requestAnimationFrame(() => {
      shown = appear(element, group);
    });
  };

  const leave = () => {
    cancelAnimationFrame(frame);

    if (shown) {
      // Numbers only from here: the animation would keep the gone content in memory.
      Object.assign(shown, onScreen(shown), {
        move: undefined,
        goneAt: performance.now(),
      });
      shown = undefined;
    }
  };

  // Closed content may stay in the document and be opened again as it is.
  const observer = new MutationObserver(() => {
    leave();

    if (!element.hasAttribute('data-closed')) {
      enter();
    }
  });
  observer.observe(element, { attributeFilter: ['data-closed'] });
  enter();

  return () => {
    observer.disconnect();
    leave();
  };
};
