import { createMotionPace } from './motionPace';

/** An install is drawn at half the rate of a motion: it goes on for minutes. */
export const INSTALL_FRAME_MS = 1000 / 30;
const MOTION_FRAME_MS = 1000 / 60;

/**
 * The protection of a weak GPU for installs. Apart from that of swaps and turns: an install
 * runs beside unpacking and other heavy work, and must not hold the island still for good.
 */
const createInstallPace = () => {
  const pace = createMotionPace();
  let intervals: number[] = [];

  return {
    getQuality: pace.getQuality,
    giveUp: pace.giveUp,
    /** Takes in the time since the frame before, in milliseconds. */
    count: (interval: number): void => {
      // The thresholds are those of a motion at 60 frames: only the time over count.
      intervals.push(interval - (INSTALL_FRAME_MS - MOTION_FRAME_MS));

      if (pace.addFrames(intervals)) {
        intervals = [];
      }
    },
  };
};

export type InstallPace = ReturnType<typeof createInstallPace>;

/** One for the app, as the video card is. */
export const installPace = createInstallPace();
