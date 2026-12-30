import {
  getIslandKey,
  getIslandOutput,
  getIslandView,
  type IslandRequest,
} from '../model/islandPicture';
import { drawIsland, setupIsland } from '../model/islandProgram';
import { composeIsland } from '../model/islandScene';
import { createGpuProbe } from './createGpuProbe';
import { createIslandMotion } from './createIslandMotion';
import { copyPicture, createPictureRenderer } from './createPictureRenderer';

// 16 MB of pictures: a few of the largest, dozens of the usual size.
const MAX_CACHED_PIXELS = 4_000_000;

// An island takes tens of milliseconds: the page is shown first. A frame's callback runs before
// the frame is painted, so the draw waits for the one after it.
const afterPaint = (run: () => void): void => {
  requestAnimationFrame(() => requestAnimationFrame(run));
};

const createIslandRenderer = () =>
  createPictureRenderer({
    maxPixels: MAX_CACHED_PIXELS,
    getKey: getIslandKey,
    // An install changes all the time: its frames would push everything else out.
    isKept: (request: IslandRequest) => request.state !== 'installing',
    setup: setupIsland,
    render: (gl, canvas, resources, request) => {
      drawIsland(
        gl,
        canvas,
        resources,
        request.frame?.scene ?? composeIsland(request),
        getIslandView(request),
      );

      const output = getIslandOutput(request);
      const picture = copyPicture(
        canvas,
        [0, 0, canvas.width, canvas.height],
        output.width,
        output.height,
      );

      // Gives the drawing buffer back until the next draw.
      canvas.width = 1;
      canvas.height = 1;

      return picture;
    },
    schedule: afterPaint,
  });

const createRenderer = () => {
  const pictures = createIslandRenderer();

  const motion = createIslandMotion(pictures);
  const probe = createGpuProbe(pictures.draw, motion.isBusy);

  return {
    isAvailable: pictures.isAvailable,
    getKey: pictures.getKey,
    ...motion,
    paint: (...args: Parameters<typeof motion.paint>): void => {
      probe.notice(args[1]);
      motion.paint(...args);
    },
  };
};

let renderer: ReturnType<typeof createRenderer> | undefined;

/** The one renderer of the islands, with a context of its own beside that of the cubes. */
export const useIslandRenderer = () => (renderer ??= createRenderer());
