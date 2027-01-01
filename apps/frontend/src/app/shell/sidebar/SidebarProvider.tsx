import { useLocation } from '@solidjs/router';
import {
  createEffect,
  onSettled,
  type Accessor,
  type ParentComponent,
} from 'solid-js';

import {
  createCollapsibleList,
  hasOpenDialog,
  isInPopper,
  isToggleListShortcut,
  POPPER_SELECTOR,
} from '@/shared/ui-kit';
import { createMediaQuery, createRequiredContext } from '@/shared/utils';

export const SIDEBAR_EXPANDED_KEY = 'sidebar.expanded';

export const SIDEBAR_ID = 'app-sidebar';
/** The toggle, in the title bar. */
const TOGGLE_SELECTOR = '[data-sidebar-toggle]';

/** Wide enough for the names to be shown until the user says otherwise. */
const WIDE_QUERY = '(min-width: 1500px)';

type SidebarState = {
  isExpanded: Accessor<boolean>;
  /** Expanded over the page, not beside it. */
  isOverlay: Accessor<boolean>;
  toggle: () => void;
  /** For a choice made in the sidebar: it has nothing more to do over the page. */
  dismiss: () => void;
};

const [SidebarContext, useSidebarContext] = createRequiredContext<SidebarState>(
  'useSidebar must be used within SidebarProvider',
);

export const useSidebar = useSidebarContext;

/** Holds what the title bar and the sidebar share. Call under the router. */
export const SidebarProvider: ParentComponent = (props) => {
  const location = useLocation();

  const isWide = createMediaQuery(WIDE_QUERY);

  const { isExpanded, isOverlay, toggle, dismiss } = createCollapsibleList({
    storageKey: SIDEBAR_EXPANDED_KEY,
    // The width of the window decides.
    isExpandedByDefault: isWide,
  });

  const closeOverlay = () => {
    const focused = document.activeElement;
    dismiss();

    // The button that opened it, so that the keyboard is not left in a hidden list.
    if (focused?.closest(`#${SIDEBAR_ID}`)) {
      document.querySelector<HTMLElement>(TOGGLE_SELECTOR)?.focus();
    }
  };

  // Going elsewhere, a dialog opened through the URL included.
  createEffect(() => `${location.pathname}${location.search}`, dismiss);

  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (hasOpenDialog() || event.defaultPrevented) {
        return;
      }

      if (isToggleListShortcut(event)) {
        event.preventDefault();

        if (!event.repeat) {
          toggle();
        }

        return;
      }

      if (event.key === 'Escape' && isOverlay() && !isInPopper(event.target)) {
        event.preventDefault();
        closeOverlay();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (
        !isOverlay() ||
        hasOpenDialog() ||
        !(event.target instanceof Element)
      ) {
        return;
      }

      const isInside = event.target.closest(
        `#${SIDEBAR_ID}, ${TOGGLE_SELECTOR}, ${POPPER_SELECTOR}`,
      );

      // A modal menu takes the pointer from the page, so a press on it too lands outside.
      // It closes that layer alone.
      if (document.body.style.pointerEvents === 'none') {
        return;
      }

      // The list reaches under the title bar: dragging the window by it keeps it open.
      const isDrag = event.target.matches('[data-tauri-drag-region]');

      if (!isInside && !isDrag) {
        dismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown, true);
    };
  });

  return (
    <SidebarContext
      value={{
        isExpanded,
        isOverlay,
        toggle,
        dismiss,
      }}
    >
      {props.children}
    </SidebarContext>
  );
};
