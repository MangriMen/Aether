import { createElementSize } from '@solid-primitives/resize-observer';
import { createEffect, untrack, type Accessor } from 'solid-js';

/**
 * Under this width of the view the list and the details of a plugin take turns: beside the list
 * the details would have no room for their buttons.
 */
const SIDE_BY_SIDE_WIDTH = 600;

/**
 * Whether the view is too narrow for the details to stand beside the list, so that they take its
 * place. The focus follows: to the way back when the details cover the list, and to the plugin's
 * card when the list is shown again.
 */
export const useNarrowPluginDetails = (
  root: Accessor<HTMLElement | undefined>,
  selectedPluginId: Accessor<string | undefined>,
  hasSelectedPlugin: Accessor<boolean>,
) => {
  const size = createElementSize(root);
  // `clientWidth`, not `width`: the dialog zooms in, and a scaled width would stay until the
  // next resize. None until it is measured.
  const isNarrow = () =>
    !!size.clientWidth && size.clientWidth < SIDE_BY_SIDE_WIDTH;
  const isCovering = () => isNarrow() && hasSelectedPlugin();

  // The focus moves only off what is being hidden, the cards or else the way back and the
  // closing details, or when it was lost: it then sits on the body or on what holds the view.
  // What stays on screen keeps it through a resize, as does a dialog over the view.
  const isFocusHidden = (view: HTMLElement, isCovered: boolean) => {
    const focused = document.activeElement;

    if (!focused || focused.contains(view)) {
      return true;
    }

    return (
      view.contains(focused) &&
      !!focused.closest(
        isCovered ? '[data-plugin-id]' : '[data-plugins-back], [inert]',
      )
    );
  };

  createEffect(
    () => (isCovering() ? selectedPluginId() : undefined),
    (coveredBy, previouslyCoveredBy) => {
      const view = untrack(root);
      const isCovered = coveredBy !== undefined;

      if (
        coveredBy === previouslyCoveredBy ||
        !view ||
        !isFocusHidden(view, isCovered)
      ) {
        return;
      }

      if (isCovered) {
        view
          .querySelector<HTMLElement>('[data-plugins-back]')
          ?.focus({ preventScroll: true });
        return;
      }

      const cards = [...view.querySelectorAll<HTMLElement>('[data-plugin-id]')];
      const card =
        cards.find((item) => item.dataset.pluginId === previouslyCoveredBy) ??
        cards[0];

      card?.focus();
    },
  );

  return { isNarrow, isCovering };
};
