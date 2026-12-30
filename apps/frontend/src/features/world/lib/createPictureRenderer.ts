import { createDrawQueue } from '../model/drawQueue';
import { createPictureCache } from '../model/pictureCache';
import { createWebglContext } from './createWebglContext';

/** What comes with a picture to paint besides what it shows. */
export type PaintNote = {
  /** The box has been away, so what it showed was not seen to change. */
  isAfresh?: boolean;
  /** Told once the picture is on the canvas. */
  onShown?: () => void;
};

export type PictureRendererOptions<Request, Resources> = {
  /** How many pixels of drawn pictures are kept. */
  maxPixels: number;
  /** Tells pictures apart: two requests with one key look the same. */
  getKey: (request: Request) => string;
  /** Whether the picture is worth keeping. */
  isKept: (request: Request) => boolean;
  setup: (gl: WebGL2RenderingContext) => Resources;
  /** Draws with the GPU and returns a copy of the result. */
  render: (
    gl: WebGL2RenderingContext,
    canvas: HTMLCanvasElement,
    resources: Resources,
    request: Request,
  ) => HTMLCanvasElement;
  /** When the next portion of the draws runs; the next frame by default. */
  schedule?: (run: () => void) => void;
};

const getContext2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('Could not get a 2D canvas');
  }

  return context;
};

/** A canvas of this size with a part of `source` scaled into it. */
export const copyPicture = (
  source: HTMLCanvasElement,
  [x, y, width, height]: readonly [number, number, number, number],
  targetWidth: number,
  targetHeight: number,
): HTMLCanvasElement => {
  const picture = document.createElement('canvas');
  picture.width = targetWidth;
  picture.height = targetHeight;

  const context = getContext2d(picture);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    source,
    x,
    y,
    width,
    height,
    0,
    0,
    targetWidth,
    targetHeight,
  );

  return picture;
};

/**
 * Puts `source`, or a part of it, scaled to this size, in place of what the canvas shows. For
 * the frames of a motion: the size of the canvas is not set anew each time.
 */
export const replacePicture = (
  target: HTMLCanvasElement,
  source: HTMLCanvasElement,
  width: number,
  height: number,
  [x, y, partWidth, partHeight]: readonly [number, number, number, number] = [
    0,
    0,
    source.width,
    source.height,
  ],
): void => {
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }

  const context = getContext2d(target);
  context.globalCompositeOperation = 'copy';
  context.drawImage(source, x, y, partWidth, partHeight, 0, 0, width, height);
};

/**
 * One WebGL context that draws pictures and puts copies of them on the canvases of the page.
 * Draws are spread over frames, and a picture once drawn is kept.
 */
export const createPictureRenderer = <Request, Resources>(
  options: PictureRendererOptions<Request, Resources>,
) => {
  const cache = createPictureCache<HTMLCanvasElement>(options.maxPixels);
  const queue = createDrawQueue<HTMLCanvasElement>(options.schedule);
  const context = createWebglContext({
    setup: options.setup,
    onLost: cache.clear,
  });

  const show = (target: HTMLCanvasElement, picture: HTMLCanvasElement) => {
    target.width = picture.width;
    target.height = picture.height;
    getContext2d(target).drawImage(picture, 0, 0);
  };

  /**
   * Puts the picture on the canvas: at once when it is already drawn, else in one of the
   * next frames.
   */
  const paint = (
    target: HTMLCanvasElement,
    request: Request,
    onError: (err: unknown) => void,
    { onShown }: PaintNote = {},
  ): void => {
    const key = options.getKey(request);
    const kept = cache.get(key);

    try {
      if (kept) {
        queue.remove(target);
        show(target, kept);
        onShown?.();

        return;
      }
    } catch (err: unknown) {
      onError(err);

      return;
    }

    queue.add(target, () => {
      try {
        // Another canvas of the queue may have drawn the same picture.
        const picture =
          cache.get(key) ??
          context.draw((gl, source, resources) =>
            options.render(gl, source, resources, request),
          );

        if (picture) {
          if (options.isKept(request)) {
            cache.set(key, picture);
          }

          show(target, picture);
          onShown?.();
        }
      } catch (err: unknown) {
        onError(err);
      }
    });
  };

  return {
    isAvailable: context.isAvailable,
    /** For what draws on the context by itself, see createWebglContext. */
    draw: context.draw,
    getKey: options.getKey,
    paint,
    cancel: queue.remove,
  };
};
