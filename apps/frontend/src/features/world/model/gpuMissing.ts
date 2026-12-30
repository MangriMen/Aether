import { createRoot, createSignal } from 'solid-js';

// One for the app, as the GPU is: found once and never taken back.
const [isGpuMissing, setIsGpuMissing] = createRoot(() => createSignal(false));

/** Whether the worlds were found to be drawn by the processor. */
export { isGpuMissing };

export const markGpuMissing = (): void => {
  setIsGpuMissing(true);
};
