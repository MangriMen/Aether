import { createSignal, type Accessor } from 'solid-js';

let pixelRatio: Accessor<number> | undefined;

// The query names one ratio, so every change needs a query of its own.
const watch = (onChange: (ratio: number) => void): void => {
  window
    .matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    .addEventListener(
      'change',
      () => {
        onChange(window.devicePixelRatio);
        watch(onChange);
      },
      { once: true },
    );
};

/** Follows the window to a screen of another density. One listener for all. */
export const usePixelRatio = (): Accessor<number> => {
  if (!pixelRatio) {
    const [ratio, setRatio] = createSignal(window.devicePixelRatio);
    watch(setRatio);
    pixelRatio = ratio;
  }

  return pixelRatio;
};
