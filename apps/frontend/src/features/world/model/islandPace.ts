import { createRoot, createSignal } from 'solid-js';

import { isGpuMissing } from './gpuMissing';
import { installPace } from './installPace';
import { createMotionPace } from './motionPace';

// One for the app, as the computer is.
const [isIslandStopped, setIsIslandStopped] = createRoot(() =>
  createSignal(false),
);

/** Whether the swaps and turns were stopped as too slow to draw. */
export { isIslandStopped };

/** The protection of swaps and turns. */
export const islandPace = createMotionPace({
  // Without a GPU the island moves only by the user's choice.
  isPatient: isGpuMissing,
  onGiveUp: () => setIsIslandStopped(true),
});

/** Forgets what the protections have seen so far. */
export const restartPaces = (): void => {
  islandPace.restart();
  installPace.restart();
  setIsIslandStopped(false);
};

/** Lets what was stopped try again, for a new choice made without a GPU. */
export const retryIsland = (): void => {
  if (isGpuMissing()) {
    restartPaces();
  }
};
