import { useTabsContext } from '@kobalte/core/tabs';
import { createEffect, createSignal, Show } from 'solid-js';

import { cn } from '@/shared/utils';

type Box = { x: number; y: number; width: number; height: number };

/**
 * The fill and the accent stripe of the selected tab, which move from one tab to another. Not
 * Kobalte's `Indicator`: that one watches only the selected tab, so it stays behind when a tab
 * is added before it, and it slides in from the first tab when it appears.
 */
export const TabsSelection = () => {
  const tabs = useTabsContext();

  const [box, setBox] = createSignal<Box>();
  const [canMove, setCanMove] = createSignal(false);

  createEffect(
    () => ({
      tab: tabs.selectedTab(),
      // A tab added or removed before the selected one moves it without resizing it
      tabs: tabs.listState().collection(),
    }),
    ({ tab }) => {
      const list = tab?.parentElement;

      if (!tab || !list) {
        return;
      }

      let frame: number | undefined;

      // Called once when observation starts, after layout, and then on every change of size
      const observer = new ResizeObserver(() => {
        // A hidden or detached tab has no place: keep the last one
        if (!tab.offsetWidth) {
          return;
        }

        setBox({
          x: tab.offsetLeft,
          y: tab.offsetTop,
          width: tab.offsetWidth,
          height: tab.offsetHeight,
        });
        frame = requestAnimationFrame(() => setCanMove(true));
      });

      observer.observe(list);
      observer.observe(tab);

      return () => {
        observer.disconnect();

        if (frame !== undefined) {
          cancelAnimationFrame(frame);
        }
      };
    },
  );

  const isVertical = () => tabs.orientation() === 'vertical';

  return (
    <Show when={box()}>
      {(place) => (
        <div
          aria-hidden='true'
          class={cn(
            'left-0 top-0 rounded-md pointer-events-none absolute',
            // A vertical tab fills itself at once: only the stripe moves there
            !isVertical() && 'bg-selected border',
            canMove() &&
              'ease-custom-expo duration-move transition-[translate,width,height]',
          )}
          style={{
            translate: `${place().x}px ${place().y}px`,
            width: `${place().width}px`,
            height: `${place().height}px`,
          }}
        >
          <span
            class={cn(
              'rounded-full bg-indicator absolute',
              isVertical()
                ? 'left-0 h-4 w-[3px] top-1/2 -translate-y-1/2'
                : 'bottom-0 h-[3px] w-4 left-1/2 -translate-x-1/2',
            )}
          />
        </div>
      )}
    </Show>
  );
};
