import { logDebug, logError } from '@/shared/log';

import type { IslandPaintRequest } from './createIslandMotion';
import type { createWebglContext } from './createWebglContext';

import { createGpuCheck, type GpuSample } from '../model/gpuCheck';
import { markGpuMissing } from '../model/gpuMissing';
import { restartPaces } from '../model/islandPace';
import { getIslandView } from '../model/islandPicture';
import {
  createIslandBuffers,
  deleteIslandBuffers,
  paintIsland,
  type IslandBuffers,
  type IslandResources,
} from '../model/islandProgram';
import { composeIsland, type IslandScene } from '../model/islandScene';

// The page and its first pictures come first.
const START_DELAY_MS = 1000;
// Apart enough for a passing load to pass, and for a slow probe not to be felt as a freeze.
const GAP_MS = 500;
// One size for every window, so that one limit fits them all.
const PROBE_BOX = { width: 400, height: 250, pixelRatio: 1.5 };

type Draw = ReturnType<typeof createWebglContext<IslandResources>>['draw'];

/** The time `work` takes to be done, not only to be asked for. */
const time = (gl: WebGL2RenderingContext, work: () => void): number => {
  const start = performance.now();
  work();
  // Waits for the GPU, or for the processor that stands in for it.
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  return performance.now() - start;
};

/**
 * Times a few frames of an island, once for the app, to tell a GPU from a processor that
 * keeps up with one: the pace of frames does not, see motionPace.
 */
export const createGpuProbe = (draw: Draw, isBusy: () => boolean) => {
  const check = createGpuCheck();

  const run = (request: IslandPaintRequest): void => {
    const view = getIslandView({ ...request, ...PROBE_BOX });
    let scene: IslandScene | undefined;
    let held:
      | { resources: IslandResources; buffers: IslandBuffers }
      | undefined;

    const release = (): void => {
      draw((gl, _canvas, resources) => {
        // Buffers of a context that was lost are gone with it.
        if (held?.resources === resources) {
          deleteIslandBuffers(gl, held.buffers);
        }
      });
      held = undefined;
    };

    /** `undefined` when the context was lost: the probe is given up for good. */
    const takeSample = (): GpuSample | undefined =>
      draw((gl, canvas, resources) => {
        if (held && held.resources !== resources) {
          return undefined;
        }

        held ??= { resources, buffers: createIslandBuffers(gl, view) };
        // Built whole: an install just begun has next to nothing to draw.
        scene ??= composeIsland({ ...request, state: 'ready', progress: 1 });
        canvas.width = view.width;
        canvas.height = view.height;

        const controlMs = time(gl, () => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.clear(gl.COLOR_BUFFER_BIT);
        });
        // Every part of the picture is drawn anew each time.
        resources.lit = undefined;
        resources.floored = undefined;
        const frameMs = time(gl, () => {
          paintIsland(gl, canvas, resources, held!.buffers, scene!, view);
        });
        // The shadow on the page is that of the probe: the next picture draws its own.
        resources.floored = undefined;
        canvas.width = 1;
        canvas.height = 1;

        return { frameMs, controlMs };
      });

    const step = (): void => {
      // Neither a page nobody sees nor the middle of a motion says anything of the GPU.
      if (document.hidden || isBusy()) {
        setTimeout(step, GAP_MS);

        return;
      }

      try {
        const sample = takeSample();
        const verdict = sample ? check.add(sample) : 'moves';
        logDebug('GPU probe', sample, verdict);

        if (verdict === 'more') {
          setTimeout(step, GAP_MS);

          return;
        }

        if (verdict === 'stands') {
          markGpuMissing();
          // What was stopped by the limits of a GPU gets those of a choice.
          restartPaces();
        }

        release();
      } catch (err: unknown) {
        logError('Could not time the drawing of an island', err);
        release();
      }
    };

    step();
  };

  const start = (request: IslandPaintRequest): void => {
    // Where the browser names what draws, and it is no GPU, there is nothing to time.
    if (draw((_gl, _canvas, resources) => resources.isSoftware)) {
      markGpuMissing();

      return;
    }

    setTimeout(() => run(request), START_DELAY_MS);
  };

  return {
    /** Told of every island asked for: the first that may move starts the probe. */
    notice: (request: IslandPaintRequest): void => {
      if (check.claim(Boolean(request.isMoving || request.isAnimated))) {
        // The name is asked at once, but not before the page is shown: it takes a context
        // and its programs. A frame's callback runs before the frame is painted.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => start(request)),
        );
      }
    },
  };
};
