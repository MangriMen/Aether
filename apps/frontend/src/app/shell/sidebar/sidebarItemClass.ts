/** A square with an icon, or a row with the icon and the name. */
export const sidebarItemClass = (isExpanded: boolean) =>
  isExpanded
    ? 'relative aspect-auto w-full justify-start gap-3 px-2.5'
    : 'relative';
