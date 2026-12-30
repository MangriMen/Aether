/** One probe: how long a whole island took to draw, and an empty frame just before it. */
export interface GpuSample {
  frameMs: number;
  controlMs: number;
}

/** `more`: the probes go on. */
export type GpuVerdict = 'more' | 'moves' | 'stands';

// A whole island drawn slower than this is drawn without a GPU. So high that a real one that
// slow could not move it anyway. Measured: 2–5 ms on an RTX 4070 Ti; on a laptop's HD 620 on
// battery the first fast frame 17–30 ms, after counted frames as slow as 59; without a GPU
// 52–78 ms in llvmpipe on 16 threads and 750 ms in SwiftShader. About halfway between the
// two sides. WARP takes 21–42 ms: it is told by its name.
const FRAME_LIMIT_MS = 40;
// An empty frame this slow: the machine is busy with something else, the probe says nothing.
const CONTROL_LIMIT_MS = 5;
// The first frame meets the allocation of the buffers.
const WARMUP = 1;
const COUNTED = 5;
// So far past the limit that fewer frames do, and each of them is a stall.
const HOPELESS_MS = FRAME_LIMIT_MS * 4;
const HOPELESS_COUNTED = 3;
const MOST_SAMPLES = 12;

/**
 * Decides whether there is a GPU at all, once for the app. Only a run of slow frames says
 * there is none: a load can make a frame slower, never faster. Unsure means it moves.
 */
export const createGpuCheck = () => {
  let isClaimed = false;
  let taken = 0;
  const slow: number[] = [];

  return {
    /** True once: for the first island that is allowed to move. */
    claim: (isAllowed: boolean): boolean => {
      if (isClaimed || !isAllowed) {
        return false;
      }

      isClaimed = true;

      return true;
    },
    add: ({ frameMs, controlMs }: GpuSample): GpuVerdict => {
      taken += 1;

      if (taken > WARMUP && controlMs <= CONTROL_LIMIT_MS) {
        if (frameMs <= FRAME_LIMIT_MS) {
          return 'moves';
        }

        slow.push(frameMs);
      }

      const isHopeless =
        slow.length >= HOPELESS_COUNTED && slow.every((ms) => ms > HOPELESS_MS);

      if (slow.length >= COUNTED || isHopeless) {
        return 'stands';
      }

      return taken < MOST_SAMPLES ? 'more' : 'moves';
    },
  };
};
