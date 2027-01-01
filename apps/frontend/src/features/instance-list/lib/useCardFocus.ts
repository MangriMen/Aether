import { createEffect } from 'solid-js';

import { ARROW_NAV_ITEM_ATTRIBUTE } from '@/shared/ui-kit';

import { GROUP_HEADING_ATTRIBUTE } from './useGroupActions';

const CARD_SELECTOR = `[${ARROW_NAV_ITEM_ATTRIBUTE}]`;

const LAYER_ROLES = ['menu', 'dialog', 'alertdialog'];
const LAYER = LAYER_ROLES.map((role) => `[role="${role}"]`).join();
// By role too: a closed trigger of a menu is marked the same way.
const CLOSING_LAYER = LAYER_ROLES.map(
  (role) => `[role="${role}"][data-closed]`,
).join();

/**
 * A card that leaves the list takes the focus with it: its neighbour gets it. A card that only
 * moves keeps it.
 */
export const useCardFocus = (
  /** The keys of the cards in sight. */
  shownKeys: () => ReadonlySet<string>,
  /** What changes when the cards change their places. */
  order: () => unknown,
  getFallback: () => HTMLElement | undefined,
) => {
  let grid: HTMLDivElement | undefined;
  let focusedCard: { element: Element; index: number } | undefined;

  const isGone = (element: Element) =>
    !element.isConnected || element.closest('[hidden]') !== null;

  const cards = () =>
    [...(grid?.querySelectorAll<HTMLElement>(CARD_SELECTOR) ?? [])].filter(
      (card) => !isGone(card),
    );

  // The card is the whole block: its play button has the focus of the card too.
  const handleFocusIn = (event: FocusEvent) => {
    const block = [...(grid?.children ?? [])].find((child) =>
      child.contains(event.target as Node),
    );

    // A menu or a dialog of a card is outside of the grid, and is still that card's.
    if (!block) {
      return;
    }

    // A tile of the grid is the card itself.
    const element = block.matches(CARD_SELECTOR)
      ? block
      : block.querySelector(CARD_SELECTOR);
    const index = cards().findIndex((card) => card === element);

    focusedCard = element && index >= 0 ? { element, index } : undefined;
  };

  // Focus that left a card still in sight was taken away by the user: it is not brought back.
  const handleFocusOut = (event: FocusEvent) => {
    const to = event.relatedTarget as Element | null;

    if (to) {
      // A menu or a dialog of a card is outside of the grid, and is still that card's.
      if (!grid?.contains(to) && !to.closest(LAYER)) {
        focusedCard = undefined;
      }

      return;
    }

    // A menu or a dialog that goes has not been left by the user. It gives the focus back only
    // later, and by then what was chosen in it may have taken the card away.
    if ((event.target as Element).closest(LAYER)) {
      return;
    }

    // Later: a card that is being hidden is not marked so yet.
    queueMicrotask(() => {
      if (
        focusedCard &&
        !isGone(focusedCard.element) &&
        document.activeElement === document.body
      ) {
        focusedCard = undefined;
      }
    });
  };

  /** The heading over a card that went into its collapsed group. */
  const collapsedOver = (element: Element) => {
    let slot = [...(grid?.children ?? [])].find((child) =>
      child.contains(element),
    );
    let heading: HTMLElement | null = null;

    while (slot && !heading) {
      heading = slot.querySelector(`[${GROUP_HEADING_ATTRIBUTE}]`);
      slot = slot.previousElementSibling ?? undefined;
    }

    return heading?.getAttribute('aria-expanded') === 'false' &&
      !isGone(heading)
      ? heading
      : undefined;
  };

  const restoreFocus = () => {
    const active = document.activeElement;

    if (
      !focusedCard ||
      !isGone(focusedCard.element) ||
      // A hidden card may keep it for a moment. A menu or a dialog on its way out still has
      // it, and has nowhere to give it back to.
      (active !== document.body &&
        !(active && isGone(active)) &&
        !active?.closest(CLOSING_LAYER))
    ) {
      return;
    }

    const left = cards();
    // Its index is of the list as it was found, which says nothing about a collapsed one.
    const next =
      collapsedOver(focusedCard.element) ??
      left[Math.min(focusedCard.index, left.length - 1)];

    focusedCard = undefined;
    (next ?? getFallback())?.focus();
  };

  createEffect(
    () => shownKeys(),
    () => {
      restoreFocus();

      // A closing layer gives the focus back a task later.
      const timer = setTimeout(restoreFocus);

      return () => clearTimeout(timer);
    },
  );

  // A webview without `moveBefore` drops the focus of a node it moves.
  createEffect(
    // Read before the list is changed.
    () => {
      order();
      return document.activeElement as HTMLElement | null;
    },
    (focused) => {
      if (!focused || !grid?.contains(focused) || isGone(focused)) {
        return;
      }

      if (document.activeElement === document.body) {
        focused.focus();
      }

      if (focusedCard) {
        const index = cards().findIndex(
          (card) => card === focusedCard?.element,
        );
        focusedCard = { element: focusedCard.element, index };
      }
    },
  );

  return {
    setGrid: (element: HTMLDivElement) => (grid = element),
    handleFocusIn,
    handleFocusOut,
  };
};
