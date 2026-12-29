import { createEffect, createSignal, Show, type Component } from 'solid-js';

import type { Stripe, StripeMove } from '../model/selectionStripe';

import {
  moveBetween,
  placeStripe,
  stripeTransition,
} from '../model/selectionStripe';

export type SelectionStripeProps = {
  /** The chosen one; without it there is no stripe. */
  item: HTMLElement | undefined;
  /** The positioned element the stripe is put in; the parent of `item` when absent. */
  container?: HTMLElement | undefined;
  isVertical: boolean;
  /** Changes when the item may have moved without changing its size. */
  revision?: unknown;
};

// By offsets, not by rects: those are off while a dialog is still growing.
const boxInside = (item: HTMLElement, container: HTMLElement) => {
  let x = 0;
  let y = 0;
  let element: Element | null = item;

  while (element instanceof HTMLElement && element !== container) {
    x += element.offsetLeft;
    y += element.offsetTop;
    element = element.offsetParent;
  }

  return { x, y, width: item.offsetWidth, height: item.offsetHeight };
};

/** The accent stripe of the chosen item, which moves from one item to another. */
export const SelectionStripe: Component<SelectionStripeProps> = (props) => {
  const [stripe, setStripe] = createSignal<Stripe & { move: StripeMove }>();
  let last: { item: HTMLElement; start: number; place: string } | undefined;

  createEffect(
    () => ({
      item: props.item,
      container: props.container ?? props.item?.parentElement,
      isVertical: props.isVertical,
      revision: props.revision,
    }),
    ({ item, container, isVertical }) => {
      if (!item || !container) {
        last = undefined;
        setStripe(undefined);
        return;
      }

      // Called once when observation starts, after layout, and then on every change of size
      const observer = new ResizeObserver(() => {
        // A hidden or detached item has no place: keep the last one
        if (!item.offsetWidth) {
          return;
        }

        const place = placeStripe(
          boxInside(item, container),
          { width: container.clientWidth, height: container.clientHeight },
          isVertical,
        );
        const written = Object.values(place).join();

        // Setting the same place again would cut a move short
        if (last?.item === item && last.place === written) {
          return;
        }

        const start = isVertical ? place.top : place.left;
        const move = moveBetween(
          last && { tab: last.item, start: last.start },
          {
            tab: item,
            start,
          },
        );

        last = { item, start, place: written };
        setStripe({ ...place, move });
      });

      observer.observe(container);
      observer.observe(item);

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
            transition: stripeTransition(place().move, props.isVertical),
          }}
        />
      )}
    </Show>
  );
};
