const ALT_SCROLL_FACTOR = 5;
/** What a browser takes for one line, for a wheel that counts in lines. */
const LINE_PX = 40;

const AXES = {
  x: { offset: 'scrollLeft', size: 'scrollWidth', view: 'clientWidth' },
  y: { offset: 'scrollTop', size: 'scrollHeight', view: 'clientHeight' },
} as const;

type Axis = keyof typeof AXES;

/**
 * What the browser would scroll: the nearest area with room left that way. An area at its edge
 * passes the wheel outwards, unless its `overscroll-behavior` keeps it.
 */
const findScroller = (from: Element, axis: Axis, delta: number) => {
  const keys = AXES[axis];

  for (
    let element: Element | null = from;
    element;
    element = element.parentElement
  ) {
    const style = getComputedStyle(element);
    const overflow = style.getPropertyValue(`overflow-${axis}`);
    const scrolls =
      element === document.documentElement
        ? overflow !== 'hidden' && overflow !== 'clip'
        : overflow === 'auto' || overflow === 'scroll';

    if (!scrolls) {
      continue;
    }

    const offset = element[keys.offset];
    const room =
      delta > 0 ? element[keys.size] - element[keys.view] - offset : offset;

    // Under a whole pixel is rounding at a fractional scale, not room.
    if (room >= 1) {
      return element;
    }

    const overscroll = style.getPropertyValue(`overscroll-behavior-${axis}`);

    if (overscroll === 'contain' || overscroll === 'none') {
      return undefined;
    }
  }

  return undefined;
};

/** Scrolls five times as far as the wheel asks. Tells whether anything was there to scroll. */
export const scrollFaster = (from: Element, wheel: WheelEvent) => {
  // With Shift the wheel goes sideways, and not every engine has swapped the axes itself.
  const isSwapped = wheel.shiftKey && !wheel.deltaX;
  const deltas: Record<Axis, number> = isSwapped
    ? { x: wheel.deltaY, y: 0 }
    : { x: wheel.deltaX, y: wheel.deltaY };
  let scrolled = false;

  for (const axis of ['x', 'y'] as const) {
    const delta = deltas[axis];
    const element = delta ? findScroller(from, axis, delta) : undefined;

    if (!element) {
      continue;
    }

    const keys = AXES[axis];
    const unit = [1, LINE_PX, element[keys.view]][wheel.deltaMode] ?? 1;

    element[keys.offset] += delta * unit * ALT_SCROLL_FACTOR;
    scrolled = true;
  }

  return scrolled;
};
