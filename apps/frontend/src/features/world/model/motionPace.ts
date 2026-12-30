import { FULL_DETAIL, type IslandDetail } from './islandProgram';

/** A step of the protection of a weak GPU: how a motion is drawn. */
export interface MotionQuality extends IslandDetail {
  /** Of the size of the still picture. */
  scale: number;
  /** The shadow on the page is drawn again every so many frames. */
  floorEvery: number;
}

// Each step down costs less than the one before; past the last one nothing moves.
const STEPS: readonly MotionQuality[] = [
  { ...FULL_DETAIL, scale: 1, floorEvery: 1 },
  { samples: 0, scale: 1, shadowSize: 1024, floorEvery: 1 },
  { samples: 0, scale: 0.6, shadowSize: 512, floorEvery: 2 },
];

// Under 28 frames a second; a screen of 30 Hz stays above it.
const SLOW_MS = 36;
// So slow that the steps between would only be more bad motions.
const HOPELESS_MS = 120;
// The only stop of a patient pace: a choice is kept while it is bearable. An island takes 9–22 ms
// a frame in WARP, about 80 ms in llvmpipe and 390 ms in SwiftShader.
const STALLED_MS = 250;
// The first frames of a motion meet the work of the change that started it.
const SKIPPED_INTERVALS = 2;
const RECENT_MOTIONS = 3;
const SLOW_MOTIONS = 2;
// A turn may go on for as long as the pointer is held: this much of a motion counts as one.
const WINDOW_MS = 1000;
const WINDOW_INTERVALS = 5;

const getMedian = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.floor(sorted.length / 2)] as number;
};

export interface MotionPaceOptions {
  /** Asked at each motion: whether to stop only what stalls, not what is merely slow. */
  isPatient?: () => boolean;
  onGiveUp?: () => void;
}

/**
 * Watches the time between the frames of motions and goes down a step when the GPU does not
 * keep up. It goes back up only when restarted, so the quality does not flicker between two
 * steps.
 */
export const createMotionPace = ({
  isPatient = () => false,
  onGiveUp,
}: MotionPaceOptions = {}) => {
  let step = 0;
  let recent: number[] = [];

  /** Takes in the times between the drawn frames of one motion, in milliseconds. */
  const addMotion = (intervals: readonly number[]): void => {
    // A motion of a very slow GPU has few frames: then each of them counts.
    const counted =
      intervals.length > SKIPPED_INTERVALS
        ? intervals.slice(SKIPPED_INTERVALS)
        : intervals.slice(1);

    if (!counted.length) {
      return;
    }

    recent = [...recent, getMedian(counted)].slice(-RECENT_MOTIONS);

    // One bad motion may be the doing of anything else that the computer is busy with.
    if (recent.filter((median) => median > SLOW_MS).length < SLOW_MOTIONS) {
      return;
    }

    const patient = isPatient();
    const limit = patient ? STALLED_MS : HOPELESS_MS;

    if (recent.filter((median) => median > limit).length >= SLOW_MOTIONS) {
      step = STEPS.length;
    } else {
      // A patient pace stays on the cheapest step while it is merely slow.
      step = Math.min(step + 1, patient ? STEPS.length - 1 : STEPS.length);
    }

    recent = [];

    if (step === STEPS.length) {
      onGiveUp?.();
    }
  };

  return {
    /** `undefined`: the island is not to move. */
    getQuality: (): MotionQuality | undefined => STEPS[step],
    restart: (): void => {
      step = 0;
      recent = [];
    },
    addMotion,
    /**
     * For a motion that goes on: counts its frames once there are enough of them, and says
     * so, for the caller to start over.
     */
    addFrames: (intervals: readonly number[]): boolean => {
      const span = intervals.reduce((total, interval) => total + interval, 0);

      if (intervals.length < WINDOW_INTERVALS || span < WINDOW_MS) {
        return false;
      }

      addMotion(intervals);

      return true;
    },
  };
};
