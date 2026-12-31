import { onSettled } from 'solid-js';

/** How far under the bar the cards are cut: a frame the script is late by shows nothing. */
const GAP_UNDER_BAR = 4;
const STICKY_BAR_HEIGHT = '--sticky-bar-height';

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

    /** From the top of the bar to the cut; 0 with nothing in the bar. */
    let depth = 0;

    const clip = () => {
      const cut =
        depth > 0
          ? bar.getBoundingClientRect().top +
            depth -
            content.getBoundingClientRect().top
          : 0;

      // Far out at the sides and below: rings and shadows of the cards are not to be cut.
      content.style.clipPath =
        cut > 0 ? `inset(${cut}px -100vw -100vh -100vw)` : '';
    };

    const measure = () => {
      const { height } = bar.getBoundingClientRect();
      // The cards keep the padding of the bar away from what is in it.
      const padding = parseFloat(getComputedStyle(bar).paddingBottom) || 0;

      depth = height > 0 ? height - Math.max(0, padding - GAP_UNDER_BAR) : 0;
      // A card that gets the focus is brought out from under the bar: each element of the content
      // takes this as its scroll margin. Not a scroll padding of the scroller: the field of the
      // bar would be "under the bar" too, and the list would scroll at each key typed into it.
      content.style.setProperty(STICKY_BAR_HEIGHT, `${height}px`);
      clip();
    };

    scroller.addEventListener('scroll', clip, { passive: true });

    // The filters wrap to more lines, and the list grows and shrinks.
    const observer = new ResizeObserver(measure);

    observer.observe(bar);
    observer.observe(content);

    return () => {
      scroller.removeEventListener('scroll', clip);
      observer.disconnect();
    };
  });
};
