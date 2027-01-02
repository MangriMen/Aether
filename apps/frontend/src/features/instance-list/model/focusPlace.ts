import { SELECT_PLACE_ATTRIBUTE } from './selectionContext';

/** The first of what `selector` finds that is not hidden: a hidden one takes no focus. */
export const findInSight = (page: Element | undefined, selector: string) =>
  [...(page?.querySelectorAll<HTMLElement>(selector) ?? [])].find(
    (element) => !element.closest('[hidden]'),
  );

/** Gives the focus to the first of the places that is in sight, or to `fallback`. */
export const focusPlace = (
  page: Element | undefined,
  places: readonly (string | undefined)[],
  fallback: HTMLElement | undefined,
) => {
  const inSight = [
    ...(page?.querySelectorAll<HTMLElement>(`[${SELECT_PLACE_ATTRIBUTE}]`) ??
      []),
  ].filter((element) => !element.closest('[hidden]'));

  const marked = places
    .map((place) =>
      inSight.find(
        (element) => element.getAttribute(SELECT_PLACE_ATTRIBUTE) === place,
      ),
    )
    .find(Boolean);

  // The block is marked around its checkbox, a card on its button.
  (marked?.querySelector<HTMLElement>('input') ?? marked ?? fallback)?.focus();
};
