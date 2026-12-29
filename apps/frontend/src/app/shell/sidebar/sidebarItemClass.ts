/**
 * The same row in both views: the narrow sidebar leaves room for the icon only,
 * so the icon does not move and the name is cut off by the edge.
 */
export const sidebarItemClass =
  'relative aspect-auto w-full justify-start gap-3 px-2 [&>svg]:shrink-0';

/** Marks the row whose page is shown. */
export const sidebarCurrentClass = `
  bg-accent/hover hover:bg-accent/control
  before:-left-2 before:bg-indicator before:h-4 before:w-[3px]
  before:absolute before:top-1/2 before:-translate-y-1/2
  before:rounded-full
`;
