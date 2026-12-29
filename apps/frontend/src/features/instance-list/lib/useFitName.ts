import { createEffect, createSignal, onSettled } from 'solid-js';

import { fitNameSize, MEASURE_SIZE } from '../model/fitName';

/**
 * The size of a name in its box. Counted from the widths of the words, so the page is not laid
 * out over and over.
 */
export const useFitName = (name: () => string) => {
  let box: HTMLElement | undefined;
  let text: HTMLElement | undefined;

  const [fit, setFit] = createSignal<{ size?: number; isClipped: boolean }>({
    isClipped: false,
  });

  const measure = (value: string) => {
    const context = document.createElement('canvas').getContext('2d');

    if (!box || !text || !context || box.clientWidth === 0) {
      return;
    }

    const style = getComputedStyle(text);
    const fontSize = parseFloat(style.fontSize);
    const spacing =
      (parseFloat(style.letterSpacing) || 0) * (MEASURE_SIZE / fontSize);

    context.font = `${style.fontWeight} ${MEASURE_SIZE}px ${style.fontFamily}`;

    const widthOf = (part: string) =>
      context.measureText(part).width + spacing * part.length;

    setFit(
      fitNameSize({
        wordWidths: value.trim().split(/\s+/).map(widthOf),
        spaceWidth: widthOf(' '),
        width: box.clientWidth,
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
    // The widths of another font until this one has come.
    void document.fonts?.load(`${MEASURE_SIZE}px "Days One"`, value).then(
      () => measure(value),
      () => {},
    );
  });

  return {
    fit,
    setBox: (element: HTMLElement) => (box = element),
    setText: (element: HTMLElement) => (text = element),
  };
};
