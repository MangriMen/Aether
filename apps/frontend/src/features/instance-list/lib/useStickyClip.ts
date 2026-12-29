import { onSettled } from 'solid-js';

/** How far under the bar the cards are cut: a frame the script is late by shows nothing. */
const GAP_UNDER_BAR = 4;
/** `pb-4` of the sticky bar: the cards keep this far from what is in it. */
const BAR_PADDING = 16;

/**
 * Cuts what has gone under the sticky bar. Cut, not painted over: the window may be transparent,
 * and a bar with a background of its own would show on it.
 */
export const useStickyClip = (
  getScroller: () => HTMLElement | undefined,
  getBar: () => HTMLElement | undefined,
  getContent: () => HTMLElement | undefined,
) => {
  onSettled(() => {
    const scroller = getScroller();
    const bar = getBar();
    const content = getContent();

    if (!scroller || !bar || !content) {
      return;
    }

    const clip = () => {
      const { height, bottom } = bar.getBoundingClientRect();
      const edge =
        height > 0 ? bottom - Math.max(0, BAR_PADDING - GAP_UNDER_BAR) : 0;
      const cut = height > 0 ? edge - content.getBoundingClientRect().top : 0;

      // Far out at the sides and below: rings and shadows of the cards are not to be cut.
      content.style.clipPath =
        cut > 0 ? `inset(${cut}px -100vw -100vh -100vw)` : '';
      // A card that gets the focus is brought out from under the bar.
      scroller.style.scrollPaddingTop = `${height}px`;
    };

    scroller.addEventListener('scroll', clip, { passive: true });

    // The filters wrap to more lines, and the list grows and shrinks.
    const observer = new ResizeObserver(clip);

    observer.observe(bar);
    observer.observe(content);

    return () => {
      scroller.removeEventListener('scroll', clip);
      observer.disconnect();
    };
  });
};
