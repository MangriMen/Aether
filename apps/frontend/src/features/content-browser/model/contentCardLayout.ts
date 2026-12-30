// Shared by the card and its skeleton: of one height, so the list does not jump.
export const CONTENT_CARD_CLASS =
  'gap-x-4 rounded-md bg-surface p-3 grid h-30 shrink-0 grid-cols-[5rem_minmax(0,1fr)_auto] border';

// A second column only where each one is about as wide as the list of a 1024px window (900px).
export const CONTENT_GRID_CLASS =
  'gap-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,55rem),1fr))]';
