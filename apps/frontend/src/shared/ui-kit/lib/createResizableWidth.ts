import { createSignal } from 'solid-js';

type ResizableWidthOptions = {
  defaultWidth: number;
  minWidth: number;
  /** Where the width is kept between sessions; kept for the session only when absent. */
  storageKey?: string | undefined;
  /** Space kept between the dialog and the edges of the window. */
  margin?: number;
};

const readWidth = (key: string | undefined): number | undefined => {
  if (!key) {
    return undefined;
  }

  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
};

const writeWidth = (key: string | undefined, width: number) => {
  if (!key) {
    return;
  }

  try {
    localStorage.setItem(key, String(width));
  } catch {
    /* storage may be unavailable */
  }
};

/**
 * The width of a window centered on the screen that is dragged by its side edges: both edges
 * move, so the pointer moves half as far as the window grows.
 */
export const createResizableWidth = (options: ResizableWidthOptions) => {
  const clamp = (wanted: number) => {
    const max = Math.max(
      options.minWidth,
      window.innerWidth - (options.margin ?? 32),
    );
    return Math.round(Math.min(max, Math.max(options.minWidth, wanted)));
  };

  const [width, setWidth] = createSignal(
    clamp(readWidth(options.storageKey) ?? options.defaultWidth),
  );
  const [isResizing, setIsResizing] = createSignal(false);

  /** Handlers for the edge on `side`: -1 for the left one, 1 for the right one. */
  const edgeHandlers = (side: -1 | 1) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) {
        return;
      }

      const handle = e.currentTarget as HTMLElement;
      const startX = e.clientX;
      // What is on screen, which the window may have narrowed since the width was set.
      const initialWidth = handle.parentElement?.offsetWidth || width();

      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      setIsResizing(true);

      // Kept apart from the signal: a write is not readable back until the next flush.
      let latest = width();

      const onMove = (move: PointerEvent) => {
        latest = clamp(initialWidth + side * (move.clientX - startX) * 2);
        setWidth(latest);
      };

      const onEnd = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onEnd);
        handle.removeEventListener('pointercancel', onEnd);
        setIsResizing(false);
        writeWidth(options.storageKey, latest);
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onEnd);
      handle.addEventListener('pointercancel', onEnd);
    },
    onDblClick: () => {
      const next = clamp(options.defaultWidth);
      setWidth(next);
      writeWidth(options.storageKey, next);
    },
  });

  return { width, isResizing, edgeHandlers };
};
