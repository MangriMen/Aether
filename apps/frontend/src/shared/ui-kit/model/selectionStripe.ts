/** Where a tab is inside its list. */
export type TabBox = { x: number; y: number; width: number; height: number };

export type ListSize = { width: number; height: number };

/** The way the stripe goes: its front edge moves at once, the other one follows. */
export type StripeMove = 'none' | 'forward' | 'back';

/** All four edges are set, so that each can move in its own time. */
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

type Chosen = { tab: object; start: number };

/** Only a change of tab is seen as a move: a new size puts the stripe in place at once. */
export const moveBetween = (
  from: Chosen | undefined,
  to: Chosen,
): StripeMove => {
  if (!from || from.tab === to.tab) {
    return 'none';
  }

  return to.start > from.start ? 'forward' : 'back';
};

const MOVE = '200ms cubic-bezier(0.4, 0, 0.2, 1)';
const FOLLOW_DELAY = '120ms';

/** Stretches the stripe to the new tab, then draws its tail in. */
export const stripeTransition = (move: StripeMove, isVertical: boolean) => {
  if (move === 'none') {
    return 'none';
  }

  const [start, end] = isVertical ? ['top', 'bottom'] : ['left', 'right'];
  const [front, tail] = move === 'forward' ? [end, start] : [start, end];

  return `${front} ${MOVE}, ${tail} ${MOVE} ${FOLLOW_DELAY}`;
};
