import { createEffect, createSignal, onSettled } from 'solid-js';

import { fitNameWidth, getMaxNameSize, MEASURE_SIZE } from '../model/fitName';

/** Until the block has been measured. */
const UNMEASURED = { size: 24, isClipped: false, widthIndex: 0 };

/**
 * The size of a name in a block of a given height, and the width of the column it stands in.
 * Counted from the widths of the words, so the page is not laid out over and over.
 *
 * The block is sized by the window alone. `stack` is what stands in it, the name's box among
 * the rest, and `actions` the narrowest the column can be.
 */
export const useFitName = (
  name: () => string,
  /** The widths to try as shares of the block, narrow first; none leaves the box as it is. */
  shares: () => readonly number[] | undefined,
) => {
  let block: HTMLElement | undefined;
  let stack: HTMLElement | undefined;
  let actions: HTMLElement | undefined;
  let box: HTMLElement | undefined;
  let text: HTMLElement | undefined;
  let context: CanvasRenderingContext2D | null = null;

  const [fit, setFit] = createSignal(UNMEASURED, {
    // Most frames of a resize of the window leave the size as it was.
    equals: (previous, next) =>
      previous.size === next.size &&
      previous.isClipped === next.isClipped &&
      previous.widthIndex === next.widthIndex,
  });

  const measure = (value: string, ofBlock: readonly number[] | undefined) => {
    context ??= document.createElement('canvas').getContext('2d');

    if (!block || !stack || !box || !text || !context || !box.clientWidth) {
      return;
    }

    const style = getComputedStyle(text);
    const read = (property: string) =>
      parseFloat(style.getPropertyValue(property));
    const fontSize = parseFloat(style.fontSize);
    const spacing =
      (parseFloat(style.letterSpacing) || 0) * (MEASURE_SIZE / fontSize);

    context.font = `${style.fontWeight} ${MEASURE_SIZE}px ${style.fontFamily}`;

    const ctx = context;
    const widthOf = (part: string) =>
      ctx.measureText(part).width + spacing * part.length;

    const blockWidth = block.clientWidth;
    const narrowest = actions?.offsetWidth ?? 0;
    const widths = ofBlock?.map((share) =>
      Math.max(share * blockWidth, narrowest),
    ) ?? [box.clientWidth];

    setFit(
      fitNameWidth(
        {
          wordWidths: value.trim().split(/\s+/).map(widthOf),
          spaceWidth: widthOf(' '),
          // What the rest of the stack leaves of the block.
          height: block.clientHeight - (stack.offsetHeight - box.offsetHeight),
          min: read('--name-size-min'),
          max: getMaxNameSize(
            read('--name-size-max'),
            read('--name-size-of-block'),
            block.clientHeight,
          ),
          lineHeight: parseFloat(style.lineHeight) / fontSize,
        },
        // Rounded, so the real one may be narrower: a name that fits only the rounded one
        // wraps to a second line, and the block has no height for it.
        widths.map((width) => width - 1),
        read('--name-size-comfort'),
      ),
    );
  };

  const remeasure = () => measure(name(), shares());

  onSettled(() => {
    const observer = new ResizeObserver(remeasure);

    for (const element of [block, stack, actions]) {
      if (element) {
        observer.observe(element);
      }
    }

    return () => observer.disconnect();
  });

  createEffect(
    () => [name(), shares()] as const,
    ([value, ofBlock]) => {
      measure(value, ofBlock);

      if (text) {
        const { fontFamily } = getComputedStyle(text);
        // The widths are of another font until this one has come.
        void document.fonts
          ?.load(`${MEASURE_SIZE}px ${fontFamily}`, value)
          .then(remeasure, () => {});
      }
    },
  );

  return {
    fit,
    setBlock: (element: HTMLElement) => (block = element),
    setStack: (element: HTMLElement) => (stack = element),
    setActions: (element: HTMLElement) => (actions = element),
    setBox: (element: HTMLElement) => (box = element),
    setText: (element: HTMLElement) => (text = element),
  };
};
