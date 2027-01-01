import { returnFocus } from '@/shared/ui-kit';

/**
 * For `onOpenAutoFocus` of a settings dialog: the chosen tab takes the focus, not the button
 * above the tabs, and without a tooltip, which would take the first Escape.
 */
export const focusSelectedTab = (event: Event) => {
  const tab =
    event.currentTarget instanceof Element
      ? event.currentTarget.querySelector<HTMLElement>(
          '[role="tab"][aria-selected="true"]',
        )
      : null;

  // None while the dialog shows that it is loading: the focus is left to the dialog.
  if (tab) {
    event.preventDefault();
    returnFocus(tab);
  }
};
