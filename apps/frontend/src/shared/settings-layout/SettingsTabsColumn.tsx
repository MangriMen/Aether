import type { JSX } from '@solidjs/web';

import IconMdiMenu from '~icons/mdi/menu';
import IconMdiMenuOpen from '~icons/mdi/menu-open';
import { createUniqueId, onSettled, type ParentComponent } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  createCollapsibleList,
  IconButton,
  isInPopper,
  TabsList,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { SettingsTabsContext } from './settingsTabsContext';

export const SETTINGS_TABS_EXPANDED_KEY = 'settings.tabs.expanded';

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';

export type SettingsTabsColumnProps = {
  class?: string;
  /** Under the tabs, shown only with their names. */
  footer?: JSX.Element;
};

/**
 * The tabs of a settings dialog, which collapse to their icons as the main sidebar does: by the
 * button or Ctrl+B, and over the pane on a narrow window. Its children are `SettingsTabsTrigger`.
 */
export const SettingsTabsColumn: ParentComponent<SettingsTabsColumnProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const id = createUniqueId();
  const list = createCollapsibleList({
    storageKey: SETTINGS_TABS_EXPANDED_KEY,
    isExpandedByDefault: () => true,
  });

  let root: HTMLDivElement | undefined;

  // In a dialog above this one, or below it: not for this list.
  const isForeign = (target: EventTarget | null) => {
    const dialog =
      target instanceof Element ? target.closest(DIALOG_SELECTOR) : null;

    return !!dialog && dialog !== root?.closest(DIALOG_SELECTOR);
  };

  const isOutside = (target: EventTarget | null) =>
    target instanceof Element &&
    !root?.contains(target) &&
    !isInPopper(target) &&
    !isForeign(target);

  const dismissOnOutside = (target: EventTarget | null) => {
    if (list.isOverlay() && isOutside(target)) {
      list.dismiss();
    }
  };

  onSettled(() => {
    // Capture: ahead of the dialog, which would close on the same Escape.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isForeign(event.target)) {
        return;
      }

      if (list.handleShortcut(event)) {
        return;
      }

      if (event.key === 'Escape' && list.isOverlay()) {
        event.preventDefault();
        list.dismiss();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      dismissOnOutside(event.target);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('pointerdown', handlePointerDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('pointerdown', handlePointerDown, true);
    };
  });

  const label = () =>
    list.isExpanded() ? t('settings.collapseTabs') : t('settings.expandTabs');

  return (
    // Keeps its place in the row: over the pane, the list is wider than what it holds here.
    <div
      ref={(element) => (root = element)}
      // Tab leaves the list for the pane it covers. A press on what cannot take the focus
      // sends it to the dialog around the list, which is not leaving.
      onFocusOut={({ relatedTarget }) => {
        if (!(relatedTarget instanceof Node && relatedTarget.contains(root!))) {
          dismissOnOutside(relatedTarget);
        }
      }}
      class={cn(
        'duration-small min-h-0 relative shrink-0 transition-[width]',
        {
          'w-52': list.isExpanded() && !list.isOverlay(),
          'w-10': !list.isExpanded() || list.isOverlay(),
        },
        props.class,
      )}
    >
      <div
        class={cn(
          'inset-y-0 left-0 bg-background duration-small z-10 absolute flex flex-col overflow-clip transition-[width]',
          {
            'w-52': list.isExpanded(),
            'w-10': !list.isExpanded(),
            'rounded-r-xl shadow-lg border-y border-r': list.isOverlay(),
          },
        )}
      >
        <CombinedTooltip
          label={`${label()} (Ctrl+B)`}
          placement='right'
          as={IconButton}
          size='sm'
          variant='ghost'
          class='mb-0.5 h-8 w-10 aspect-auto shrink-0 self-start'
          icon={list.isExpanded() ? IconMdiMenuOpen : IconMdiMenu}
          aria-label={label()}
          aria-controls={id}
          aria-expanded={list.isExpanded() ? 'true' : 'false'}
          aria-keyshortcuts='Control+B'
          onClick={() => list.toggle()}
        />
        {/* Scrolls by itself: the tabs stay in reach in a low window, and the footer gives
            way to them. No scrollbar among the icons: it would cover them. */}
        <div
          class={cn(
            'min-h-0 flex grow flex-col overflow-x-clip overflow-y-auto',
            {
              '[--scrollbar-size:0px]': !list.isExpanded(),
            },
          )}
        >
          <SettingsTabsContext
            value={{ isExpanded: list.isExpanded, dismiss: list.dismiss }}
          >
            <TabsList
              id={id}
              class='
                w-full min-w-0 gap-0.5 p-0 shrink-0 justify-start
                data-[orientation=vertical]:h-auto
              '
            >
              {props.children}
            </TabsList>
          </SettingsTabsContext>
          {/* Read once: each read of a JSX prop makes it anew. */}
          <div class={cn('mt-auto shrink-0', { hidden: !list.isExpanded() })}>
            {props.footer}
          </div>
        </div>
      </div>
    </div>
  );
};
