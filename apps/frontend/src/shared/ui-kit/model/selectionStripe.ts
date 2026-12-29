/** Where a tab is inside its list. */
export type TabBox = { x: number; y: number; width: number; height: number };

export type ListSize = { width: number; height: number };

/** All four edges are set, so that each can move on its own. */
export type Stripe = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

const LENGTH = 16;
const THICKNESS = 3;
const UNDER_TEXT = 2;

/** A vertical tab has the stripe at its left, a horizontal one under its text. */
export const placeStripe = (
  tab: TabBox,
  list: ListSize,
  isVertical: boolean,
): Stripe => {
  const width = isVertical ? THICKNESS : LENGTH;
  const height = isVertical ? LENGTH : THICKNESS;
  const left = isVertical ? tab.x : tab.x + (tab.width - width) / 2;
  const top = isVertical
    ? tab.y + (tab.height - height) / 2
    : tab.y + tab.height - height - UNDER_TEXT;

  return {
    left,
    top,
    right: list.width - left - width,
    bottom: list.height - top - height,
  };
};

const STRETCH = 10;
/** The part of the move spent on leaving the old tab. */
const LEAVE = 1 / 3;

export const STRIPE_MOVE_MS = 300;

export const inPixels = (stripe: Stripe) => ({
  left: `${stripe.left}px`,
  top: `${stripe.top}px`,
  right: `${stripe.right}px`,
  bottom: `${stripe.bottom}px`,
});

/**
 * As in Windows 11: the old stripe reaches a little towards the new tab, then the
 * new one appears there, longer on the side it came from, and draws in.
 */
export const stripeKeyframes = (
  from: Stripe,
  to: Stripe,
  isVertical: boolean,
) => {
  const [start, end] = isVertical
    ? (['top', 'bottom'] as const)
    : (['left', 'right'] as const);
  const [ahead, behind] = to[start] > from[start] ? [end, start] : [start, end];
  // An edge is a distance from its side of the list, so a smaller one is longer
  const leaving = { ...from, [ahead]: from[ahead] - STRETCH };
  const arriving = { ...to, [behind]: to[behind] - STRETCH };

  return [
    { ...inPixels(from), offset: 0, easing: 'ease-out' },
    { ...inPixels(leaving), offset: LEAVE },
    // The same moment: a jump, not a slide across what lies between
    {
      ...inPixels(arriving),
      offset: LEAVE,
      easing: 'cubic-bezier(0, 0, 0.2, 1)',
    },
    { ...inPixels(to), offset: 1 },
  ];
};
