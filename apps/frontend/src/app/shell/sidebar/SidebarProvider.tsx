import { makePersisted } from '@solid-primitives/storage';
import { useLocation } from '@solidjs/router';
import {
  createEffect,
  createSignal,
  onSettled,
  type Accessor,
  type ParentComponent,
} from 'solid-js';

import { hasOpenDialog } from '@/shared/ui-kit';
import { createMediaQuery, createRequiredContext } from '@/shared/utils';

export const SIDEBAR_EXPANDED_KEY = 'sidebar.expanded';

export const SIDEBAR_ID = 'app-sidebar';
/** The toggle, in the title bar. */
const TOGGLE_SELECTOR = '[data-sidebar-toggle]';

/** Wide enough for the names to be shown until the user says otherwise. */
const WIDE_QUERY = '(min-width: 1500px)';
/** Too narrow to give the names their own column: they go over the page. */
const NARROW_QUERY = '(max-width: 900px)';

/** What opens out of the sidebar, a menu of its own: a press or Escape there is not one outside. */
const POPPER_SELECTOR = '[data-popper-positioner]';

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
  const isNarrow = createMediaQuery(NARROW_QUERY);

  // `null` until the user presses the button: the width of the window decides.
  const [choice, setChoice] = makePersisted(
    createSignal<boolean | null>(null),
    { name: SIDEBAR_EXPANDED_KEY },
  );
  // Never kept: over the page, the sidebar is open only for as long as it is used.
  const [isOverlayOpen, setIsOverlayOpen] = createSignal(false);

  const isOverlay = () => isNarrow() && isOverlayOpen();
  const isExpanded = () =>
    isNarrow() ? isOverlayOpen() : (choice() ?? isWide());

  const toggle = () => {
    if (isNarrow()) {
      setIsOverlayOpen((open) => !open);
    } else {
      setChoice(!isExpanded());
    }
  };

  const closeOverlay = () => {
    const focused = document.activeElement;
    setIsOverlayOpen(false);

    // The button that opened it, so that the keyboard is not left in a hidden list.
    if (focused?.closest(`#${SIDEBAR_ID}`)) {
      document.querySelector<HTMLElement>(TOGGLE_SELECTOR)?.focus();
    }
  };

  // Going elsewhere, a dialog opened through the URL included, or widening the window.
  createEffect(
    () => `${location.pathname}${location.search} ${isNarrow()}`,
    () => {
      setIsOverlayOpen(false);
    },
  );

  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (hasOpenDialog() || event.defaultPrevented) {
        return;
      }

      // By the key, not the letter it types: the shortcut works in any layout.
      if (
        event.code === 'KeyB' &&
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();

        if (!event.repeat) {
          toggle();
        }

        return;
      }

      const isInPopper =
        event.target instanceof Element &&
        event.target.closest(POPPER_SELECTOR);

      if (event.key === 'Escape' && isOverlay() && !isInPopper) {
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
        setIsOverlayOpen(false);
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
        dismiss: () => setIsOverlayOpen(false),
      }}
    >
      {props.children}
    </SidebarContext>
  );
};
