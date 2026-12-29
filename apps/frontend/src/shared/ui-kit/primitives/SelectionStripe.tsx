import { createEffect, createSignal, Show, type Component } from 'solid-js';

import type { Stripe } from '../model/selectionStripe';

import { areAnimationsDisabled } from '../../utils';
import {
  inPixels,
  placeStripe,
  STRIPE_MOVE_MS,
  stripeKeyframes,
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
  const [stripe, setStripe] = createSignal<Stripe>();
  let last: { item: HTMLElement; place: Stripe } | undefined;
  let span: HTMLSpanElement | undefined;
  let running: Animation | undefined;

  const move = (from: Stripe, to: Stripe, isVertical: boolean) => {
    running?.cancel();

    if (areAnimationsDisabled()) {
      return;
    }

    running = span?.animate?.(stripeKeyframes(from, to, isVertical), {
      duration: STRIPE_MOVE_MS,
    });
  };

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

        // The same place again must not cut a move short
        if (
          last?.item === item &&
          Object.values(last.place).join() === Object.values(place).join()
        ) {
          return;
        }

        // Only a change of item is a move: a new size puts the stripe in place
        if (last && last.item !== item) {
          move(last.place, place, isVertical);
        } else {
          running?.cancel();
        }

        last = { item, place };
        setStripe(place);
      });

      // A frame later: to start while other sizes are being told makes the browser
      // report a loop of them.
      const frame = requestAnimationFrame(() => {
        observer.observe(container);
        observer.observe(item);
      });

      return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
      };
    },
  );

  return (
    <Show when={stripe()}>
      {(place) => (
        <span
          ref={(element) => (span = element)}
          aria-hidden='true'
          class='bg-indicator pointer-events-none absolute rounded-full'
          style={inPixels(place())}
        />
      )}
    </Show>
  );
};
