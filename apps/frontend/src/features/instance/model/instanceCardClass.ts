/** How the list of instances shows them. */
export const INSTANCE_VIEWS = ['grid', 'rows'] as const;

export type InstanceView = (typeof INSTANCE_VIEWS)[number];

const SHELL_CLASS = `
  relative w-full min-w-0 overflow-hidden rounded-md border bg-card/card
  text-left outline-none
  hover:bg-card/hover
  focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0
  active:bg-card/active
`;

const GRID_CLASS = `
  flex h-max flex-col gap-2 p-2 drop-shadow-md
  active:animate-bump-out
`;

/**
 * The columns are fixed so that they line up from row to row: the picture, the name, the loader
 * with the version, when it was played and for how long. A narrow list loses the hours first,
 * then the date. The room on the right is for the play button.
 */
const ROW_CLASS = `
  grid h-12 grid-cols-[2.25rem_minmax(0,1fr)_10rem_9rem_5rem] items-center
  gap-3 py-0 pr-12 pl-1.5
  focus-visible:ring-inset
  @max-[44rem]/instances:grid-cols-[2.25rem_minmax(0,1fr)_10rem_9rem]
  @max-[36rem]/instances:grid-cols-[2.25rem_minmax(0,1fr)_10rem]
`;

/** The shell of an instance card, so cards of other kinds (a damaged one) keep its size and look. */
export const getInstanceCardClass = (view: InstanceView = 'grid') =>
  `${SHELL_CLASS} ${view === 'rows' ? ROW_CLASS : GRID_CLASS}`;

/** The picture of a card: a square as wide as the card, or a small one at the start of a row. */
export const getInstanceCardIconClass = (view: InstanceView = 'grid') =>
  view === 'rows'
    ? 'size-9 min-h-0 min-w-0'
    : 'size-auto min-h-0 w-full min-w-0';

/**
 * Lies over the picture of a card, for what stands in its corner: the padding of the card, its
 * border and the padding of the block around it.
 */
export const INSTANCE_CARD_ICON_OVERLAY_CLASS =
  'pointer-events-none absolute inset-x-2.75 top-2.75 aspect-square';
