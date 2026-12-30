import type { PaintNote } from './createPictureRenderer';

import { drawCube, setupCube, SUPERSAMPLING } from '../model/cubeDraw';
import {
  getCubeKey,
  getCubePixels,
  type CubeRequest,
} from '../model/cubePicture';
import { markGpuMissing } from '../model/gpuMissing';
import { toProgressStep } from '../model/world';
import { createCubeShows } from './createCubeShows';
import {
  copyPicture,
  createPictureRenderer,
  replacePicture,
} from './createPictureRenderer';

// 32 MB of pictures: hundreds of the usual size.
const MAX_CACHED_PIXELS = 8_000_000;

const createCubePictures = () =>
  createPictureRenderer({
    maxPixels: MAX_CACHED_PIXELS,
    getKey: getCubeKey,
    // An install changes all the time: its frames would push everything else out.
    isKept: (request: CubeRequest) => request.state !== 'installing',
    setup: setupCube,
    render: (gl, source, uniforms, request) => {
      const width = drawCube(gl, source, uniforms, request);
      const pixels = getCubePixels(request);

      // The viewport is at the bottom of the canvas.
      return copyPicture(
        source,
        [0, source.height - width, width, width],
        pixels,
        pixels,
      );
    },
  });

/** A still picture of an install is drawn in steps. */
const toStillRequest = (request: CubeRequest): CubeRequest => ({
  ...request,
  progress: toProgressStep(request.progress),
  isAnimated: false,
});

const createCubeRenderer = () => {
  const pictures = createCubePictures();
  // The still picture each canvas was last asked for.
  const stills = new WeakMap<HTMLCanvasElement, string>();

  const showStill = (
    target: HTMLCanvasElement,
    request: CubeRequest,
    onError: (err: unknown) => void,
    note?: PaintNote,
  ) => {
    const still = toStillRequest(request);
    const key = getCubeKey(still);

    // Without motion an install is asked for far more often than it looks different.
    if (request.isAnimated && stills.get(target) === key) {
      return;
    }

    stills.set(target, key);
    pictures.paint(target, still, onError, note);
  };

  const shows = createCubeShows({
    draw: (target, request, moment, quality) => {
      pictures.draw((gl, source, uniforms) => {
        // A cube may be built before any island was asked for.
        if (uniforms.isSoftware) {
          markGpuMissing();
        }

        const width = drawCube(
          gl,
          source,
          uniforms,
          request,
          moment,
          quality.scale < 1 ? 1 : SUPERSAMPLING,
        );
        const pixels = getCubePixels(request);
        replacePicture(target, source, pixels, pixels, [
          0,
          source.height - width,
          width,
          width,
        ]);
      });
    },
    showStill,
  });

  /** The canvas is out of sight or gone; true when it has to be painted anew. */
  const rest = (target: HTMLCanvasElement): boolean => {
    const isDropped = shows.drop(target);

    if (isDropped) {
      stills.delete(target);
      pictures.cancel(target);
    }

    return isDropped;
  };

  return {
    isAvailable: pictures.isAvailable,
    getKey: pictures.getKey,
    paint: (
      target: HTMLCanvasElement,
      request: CubeRequest,
      onError: (err: unknown) => void,
      note?: PaintNote,
    ) => {
      if (shows.paint(target, request, onError, note?.isAfresh)) {
        // A picture that waits for its frame would come over the install.
        pictures.cancel(target);
        stills.delete(target);
      } else {
        showStill(target, request, onError, note);
      }
    },
    rest,
    cancel: (target: HTMLCanvasElement) => {
      shows.drop(target);
      pictures.cancel(target);
    },
  };
};

let renderer: ReturnType<typeof createCubeRenderer> | undefined;

/** The one renderer of the cubes: the browser limits how many WebGL contexts there are. */
export const useCubeRenderer = () => (renderer ??= createCubeRenderer());
