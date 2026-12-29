/** The shell of an instance card, so cards of other kinds (a damaged one) keep its size and look. */
export const INSTANCE_CARD_CLASS = `
  w-full min-w-0 gap-2 rounded-md bg-card/card p-2 drop-shadow-md
  hover:bg-card/hover
  focus-visible:ring-ring
  active:animate-bump-out active:bg-card/active
  relative flex h-max flex-col overflow-hidden border
  text-left outline-none
  focus-visible:ring-2 focus-visible:ring-offset-0
`;

/** The picture of a card: a square as wide as the card. */
export const INSTANCE_CARD_ICON_CLASS = 'size-auto min-h-0 w-full min-w-0';

/**
 * Lies over the picture of a card, for what stands in its corner: the padding of the card, its
 * border and the padding of the block around it.
 */
export const INSTANCE_CARD_ICON_OVERLAY_CLASS =
  'pointer-events-none absolute inset-x-2.75 top-2.75 aspect-square';
