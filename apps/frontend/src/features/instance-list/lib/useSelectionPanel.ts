import { flush } from 'solid-js';

import { useRemovalQueueContext, type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

import type { GridItem } from '../model/instanceOrder';
import type { SelectableInstance } from '../model/selection';

import { focusPlace } from '../model/focusPlace';
import { isFocusLost } from './isFocusLost';
import { useInstanceSelection } from './useInstanceSelection';
import { useSelectionKeys } from './useSelectionKeys';
import { useSelectionPlaces } from './useSelectionPlaces';
import { useSelectionRemoval } from './useSelectionRemoval';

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
  pinnedId: () => string | null | undefined;
}) => {
  const [{ t }] = useTranslation();
  const queue = useRemovalQueueContext();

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
    () => !!queue.progress(),
  );
  const removal = useSelectionRemoval({
    page: options.page,
    search: options.search,
    selection,
    places,
    pinnedId: options.pinnedId,
    heroId: () => options.hero()?.id,
  });

  let bar: HTMLDivElement | undefined;

  const summary = () => {
    const progress = queue.progress();

    if (progress) {
      return t('home.selection.removing', {
        current: progress.current,
        total: progress.total,
      });
    }

    if (!selection.isMode()) {
      return undefined;
    }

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
      focusPlace(options.page(), [place], options.search());
    }
  };

  /** Ends the selection after an action, which may have left the focus nowhere. */
  const finish = () => leave(isFocusLost());

  useSelectionKeys(options.page, selection, removal.ask);

  return {
    selection,
    removal,
    summary,
    leave: () => leave(),
    finish,
    /** For an Escape on the page: `true` when there was a selection to end. */
    takeEscape: () => {
      if (!selection.isMode() || selection.isFrozen()) {
        return false;
      }

      leave();
      return true;
    },
    setBar: (element: HTMLDivElement) => (bar = element),
  };
};
