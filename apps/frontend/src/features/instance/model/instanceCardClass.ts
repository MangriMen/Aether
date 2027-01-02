/** How the list of instances shows them. */
export const INSTANCE_VIEWS = ['grid', 'rows'] as const;

export type InstanceView = (typeof INSTANCE_VIEWS)[number];

/** A card of one of a few instances is a low tile; the user does not choose that view. */
export type InstanceCardView = InstanceView | 'tile';

const SHELL_CLASS = `
  relative w-full min-w-0 overflow-hidden rounded-md border bg-surface
  text-left outline-none
  hover:bg-linear-to-b hover:from-secondary/hover hover:to-secondary/hover
  focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
  active:bg-linear-to-b active:from-secondary/active active:to-secondary/active
`;

const GRID_CLASS = `
  flex h-max flex-col gap-2 p-2
  active:animate-bump-out
`;

/** For the list the rows lie in: their columns go by its width. */
export const INSTANCE_LIST_CONTAINER_CLASS = '@container/instances';

const ROW_CELL_CLASS = 'truncate text-sm text-muted-foreground select-none';

/** The cells a narrow list loses, at the widths where their columns go. */
export const INSTANCE_ROW_DATE_CLASS = `${ROW_CELL_CLASS} @max-[36rem]/instances:hidden`;
export const INSTANCE_ROW_HOURS_CLASS = `${ROW_CELL_CLASS} @max-[44rem]/instances:hidden`;

/**
 * The columns are fixed so that they line up from row to row: the picture, the name, the loader
 * with the version, when it was played and for how long. A narrow list loses the hours first,
 * then the date. The room on the right is for the play button.
 */
const ROW_CLASS = `
  grid h-12 grid-cols-[2.25rem_minmax(0,1fr)_10rem_10rem_5rem] items-center
  gap-3 py-0 pr-12 pl-1.5
  @max-[44rem]/instances:grid-cols-[2.25rem_minmax(0,1fr)_10rem_10rem]
  @max-[36rem]/instances:grid-cols-[2.25rem_minmax(0,1fr)_10rem]
`;

/** Shared with what stands in a row with the tiles. */
export const INSTANCE_TILE_HEIGHT_CLASS =
  'h-15 min-[900px]:h-17 min-[1500px]:h-20';

const TILE_CLASS = `
  flex ${INSTANCE_TILE_HEIGHT_CLASS} items-center gap-3 py-0 pr-13 pl-2
  active:animate-bump-out
`;

/** Of a card marked for an action on several; its checkbox says it too, not the colour alone. */
export const INSTANCE_CARD_SELECTED_CLASS = 'border-indicator bg-indicator/10';

const CARD_CLASSES: Record<InstanceCardView, string> = {
  grid: GRID_CLASS,
  rows: ROW_CLASS,
  tile: TILE_CLASS,
};

/** The shell of an instance card, so cards of other kinds (a damaged one) keep its size and look. */
export const getInstanceCardClass = (view: InstanceCardView = 'grid') =>
  `${SHELL_CLASS} ${CARD_CLASSES[view]}`;

const ICON_CLASSES: Record<InstanceCardView, string> = {
  grid: 'size-auto min-h-0 w-full min-w-0',
  rows: 'size-9 min-h-0 min-w-0',
  tile: 'size-10 min-h-0 min-w-0 min-[900px]:size-12 min-[1500px]:size-15',
};

/**
 * The picture of a card: a square as wide as the card, or a small one at the start of a row or a
 * tile.
 */
export const getInstanceCardIconClass = (view: InstanceCardView = 'grid') =>
  ICON_CLASSES[view];

/**
 * Where the button over a card goes: over the picture, for its corner (the inset is the padding
 * of the card and its border), or at the right edge of a row or a tile.
 */
export const getInstanceCardOverlayClass = (view: InstanceCardView = 'grid') =>
  view === 'grid'
    ? 'pointer-events-none absolute inset-x-2.25 top-2.25 aspect-square'
    : 'pointer-events-none absolute inset-y-0 right-2 flex items-center';
