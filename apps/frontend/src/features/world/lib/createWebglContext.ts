import { createSignal } from 'solid-js';

import { logError } from '@/shared/log';

type WebglContextOptions<T> = {
  /** Programs and textures; made again after the context comes back. */
  setup: (gl: WebGL2RenderingContext) => T;
  /** What was drawn before is not to be trusted any more. */
  onLost: () => void;
};

/**
 * One canvas of WebGL2 that is made at the first draw and survives the loss of its context.
 * Draw only from event handlers, effects and frames: a failure writes a signal.
 */
export const createWebglContext = <T>(options: WebglContextOptions<T>) => {
  // Asked first: jsdom and old web views have no such interface to begin with.
  const [isAvailable, setIsAvailable] = createSignal(
    typeof WebGL2RenderingContext !== 'undefined',
  );

  let canvas: HTMLCanvasElement | undefined;
  let gl: WebGL2RenderingContext | null = null;
  let resources: T | undefined;

  const handleLost = (event: Event) => {
    // Without it the browser never gives the context back.
    event.preventDefault();
    resources = undefined;
    options.onLost();
    setIsAvailable(false);
  };

  const handleRestored = () => {
    setIsAvailable(true);
  };

  const open = (): WebGL2RenderingContext | null => {
    if (!canvas) {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl2', {
        premultipliedAlpha: true,
        antialias: false,
      });
      canvas.addEventListener('webglcontextlost', handleLost);
      canvas.addEventListener('webglcontextrestored', handleRestored);
    }

    return gl;
  };

  /** `undefined` when there is nothing to draw with, or the draw came to nothing. */
  const draw = <R>(
    render: (
      gl: WebGL2RenderingContext,
      canvas: HTMLCanvasElement,
      resources: T,
    ) => R,
  ): R | undefined => {
    const context = open();

    if (!context || !canvas) {
      setIsAvailable(false);

      return undefined;
    }

    if (context.isContextLost()) {
      return undefined;
    }

    try {
      resources ??= options.setup(context);
    } catch (err: unknown) {
      // A lost context fails the same calls, and it comes back.
      if (!context.isContextLost()) {
        logError('Could not prepare WebGL', err);
        setIsAvailable(false);
      }

      return undefined;
    }

    try {
      const result = render(context, canvas, resources);

      // The loss is told later than it happens: what was drawn meanwhile is empty.
      return context.isContextLost() ? undefined : result;
    } catch (err: unknown) {
      if (context.isContextLost()) {
        return undefined;
      }

      throw err;
    }
  };

  return { isAvailable, draw };
};
