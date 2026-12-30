import { createElementSize } from '@solid-primitives/resize-observer';
import { createEffect, createSignal, type Accessor } from 'solid-js';

import { useIsOverflow } from '@/shared/ui-kit';

/**
 * Whether the text of an element is cut. Measured as the element or its text changes, not on
 * hover: a tooltip that opens on focus has to know already.
 */
export const useTextOverflow = (text: Accessor<string>) => {
  const [isOverflowed, ref, update] = useIsOverflow();
  const [element, setElement] = createSignal<HTMLElement>();
  const size = createElementSize(element);

  createEffect(() => [element(), size.width, text()], update);

  const setRef = (next: HTMLElement) => {
    ref(next);
    setElement(next);
  };

  return [isOverflowed, setRef] as const;
};
