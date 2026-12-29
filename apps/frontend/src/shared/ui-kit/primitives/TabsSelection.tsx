import { useTabsContext } from '@kobalte/core/tabs';
import { createEffect, createSignal, Show } from 'solid-js';

import type { Stripe, StripeMove } from '../model/selectionStripe';

import {
  moveBetween,
  placeStripe,
  stripeTransition,
} from '../model/selectionStripe';

/**
 * The accent stripe of the selected tab, which moves from one tab to another. Not
 * Kobalte's `Indicator`: that one watches only the selected tab, so it stays behind when a tab
 * is added before it, and it slides in from the first tab when it appears.
 */
export const TabsSelection = () => {
  const tabs = useTabsContext();
  const isVertical = () => tabs.orientation() === 'vertical';

  const [stripe, setStripe] = createSignal<Stripe & { move: StripeMove }>();
  let last: { tab: HTMLElement; start: number } | undefined;

  createEffect(
    () => ({
      tab: tabs.selectedTab(),
      // A tab added or removed before the selected one moves it without resizing it
      tabs: tabs.listState().collection(),
      isVertical: isVertical(),
    }),
    ({ tab, isVertical }) => {
      const list = tab?.parentElement;

      if (!tab || !list) {
        return;
      }

      // Called once when observation starts, after layout, and then on every change of size
      const observer = new ResizeObserver(() => {
        // A hidden or detached tab has no place: keep the last one
        if (!tab.offsetWidth) {
          return;
        }

        const place = placeStripe(
          {
            x: tab.offsetLeft,
            y: tab.offsetTop,
            width: tab.offsetWidth,
            height: tab.offsetHeight,
          },
          { width: list.clientWidth, height: list.clientHeight },
          isVertical,
        );
        const start = isVertical ? place.top : place.left;
        // Only a change of tab is seen as a move: a new size puts the stripe in place at once
        const move = moveBetween(last, { tab, start });

        last = { tab, start };
        setStripe({ ...place, move });
      });

      observer.observe(list);
      observer.observe(tab);

      return () => observer.disconnect();
    },
  );

  return (
    <Show when={stripe()}>
      {(place) => (
        <span
          aria-hidden='true'
          class='bg-indicator pointer-events-none absolute rounded-full'
          style={{
            left: `${place().left}px`,
            top: `${place().top}px`,
            right: `${place().right}px`,
            bottom: `${place().bottom}px`,
            transition: stripeTransition(place().move, isVertical()),
          }}
        />
      )}
    </Show>
  );
};
