import { createEffect, createSignal, onSettled } from 'solid-js';

import { fitNameSize, MEASURE_SIZE } from '../model/fitName';

/** Until the box has been measured. */
const UNMEASURED = { size: 24, isClipped: false };

/**
 * The size of a name in its box. Counted from the widths of the words, so the page is not laid
 * out over and over.
 */
export const useFitName = (name: () => string) => {
  let box: HTMLElement | undefined;
  let text: HTMLElement | undefined;
  let context: CanvasRenderingContext2D | null = null;

  const [fit, setFit] = createSignal(UNMEASURED, {
    // Most frames of a resize of the window leave the size as it was.
    equals: (previous, next) =>
      previous.size === next.size && previous.isClipped === next.isClipped,
  });

  const measure = (value: string) => {
    context ??= document.createElement('canvas').getContext('2d');

    if (!box || !text || !context || box.clientWidth === 0) {
      return;
    }

    const style = getComputedStyle(text);
    const fontSize = parseFloat(style.fontSize);
    const spacing =
      (parseFloat(style.letterSpacing) || 0) * (MEASURE_SIZE / fontSize);

    context.font = `${style.fontWeight} ${MEASURE_SIZE}px ${style.fontFamily}`;

    const ctx = context;
    const widthOf = (part: string) =>
      ctx.measureText(part).width + spacing * part.length;

    setFit(
      fitNameSize({
        wordWidths: value.trim().split(/\s+/).map(widthOf),
        spaceWidth: widthOf(' '),
        // Rounded, so the real one may be narrower: a name that fits only the rounded one
        // wraps to a second line, and the box has no height for it.
        width: box.clientWidth - 1,
        height: box.clientHeight,
        min: parseFloat(style.getPropertyValue('--name-size-min')),
        max: parseFloat(style.getPropertyValue('--name-size-max')),
        lineHeight: parseFloat(style.lineHeight) / fontSize,
      }),
    );
  };

  onSettled(() => {
    if (!box) {
      return;
    }

    const observer = new ResizeObserver(() => measure(name()));

    observer.observe(box);

    return () => observer.disconnect();
  });

  createEffect(name, (value) => {
    measure(value);

    if (text) {
      const { fontFamily } = getComputedStyle(text);
      // The widths are of another font until this one has come.
      void document.fonts?.load(`${MEASURE_SIZE}px ${fontFamily}`, value).then(
        () => measure(value),
        () => {},
      );
    }
  });

  return {
    fit,
    setBox: (element: HTMLElement) => (box = element),
    setText: (element: HTMLElement) => (text = element),
  };
};
