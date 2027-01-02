import { flush } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';

import type { GridItem } from '../model/instanceOrder';
import type { SelectableInstance } from '../model/selection';

import { SELECT_PLACE_ATTRIBUTE } from '../model/selectionContext';
import { useInstanceSelection } from './useInstanceSelection';
import { useSelectionKeys } from './useSelectionKeys';
import { useSelectionPlaces } from './useSelectionPlaces';

/** Gives the focus to the card of a place, or to `fallback` when it is out of sight. */
const focusPlace = (
  page: Element | undefined,
  place: string | undefined,
  fallback: HTMLElement | undefined,
) => {
  const marked = [
    ...(page?.querySelectorAll<HTMLElement>(`[${SELECT_PLACE_ATTRIBUTE}]`) ??
      []),
  ].find(
    (element) =>
      element.getAttribute(SELECT_PLACE_ATTRIBUTE) === place &&
      !element.closest('[hidden]'),
  );

  // The block is marked around its checkbox, a card on its button.
  (marked?.querySelector<HTMLElement>('input') ?? marked ?? fallback)?.focus();
};

/** The selection of the home page: what it is over, what it says and how it is left. */
export const useSelectionPanel = (options: {
  page: () => Element | undefined;
  /** Where the focus goes when the card it came from is out of sight. */
  search: () => HTMLElement | undefined;
  isEnabled: () => boolean;
  instances: () => readonly SelectableInstance[] | undefined;
  hero: () => Instance | undefined;
  foundIds: () => ReadonlySet<string>;
  items: () => readonly GridItem[];
  listedIds: () => ReadonlySet<string>;
  collapsedKeys: () => ReadonlySet<string>;
}) => {
  const [{ t }] = useTranslation();

  const places = useSelectionPlaces(
    options.hero,
    options.foundIds,
    options.items,
    options.listedIds,
    options.collapsedKeys,
  );
  const selection = useInstanceSelection(
    options.isEnabled,
    options.instances,
    places,
  );

  let bar: HTMLDivElement | undefined;

  const summary = () => {
    const selected = t('home.selection.selected', {
      selected: selection.visible().length,
    });
    const hidden = selection.hiddenCount();

    return hidden > 0
      ? `${selected} · ${t('home.selection.hidden', { hidden })}`
      : selected;
  };

  /** Ends the selection; the focus does not go with the bar. */
  const leave = (isFocusLost = false) => {
    const wasInBar = !!bar?.contains(document.activeElement);
    const place = selection.returnPlace();

    selection.clear();

    if (wasInBar || isFocusLost) {
      flush();
      focusPlace(options.page(), place, options.search());
    }
  };

  /** Ends the selection after an action, which may have left the focus nowhere. */
  const finish = () => {
    const active = document.activeElement;

    // A dialog on its way out still holds the focus.
    leave(
      active === document.body ||
        !!active?.closest('[role="dialog"][data-closed]'),
    );
  };

  useSelectionKeys(options.page, selection);

  return {
    selection,
    summary,
    leave: () => leave(),
    finish,
    /** For an Escape on the page: `true` when there was a selection to end. */
    takeEscape: () => {
      if (!selection.isMode()) {
        return false;
      }

      leave();
      return true;
    },
    setBar: (element: HTMLDivElement) => (bar = element),
  };
};
