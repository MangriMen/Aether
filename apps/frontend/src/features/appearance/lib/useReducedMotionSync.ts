import { createEffect, getOwner, on } from 'solid-js';

import { showPrefersReducedMotionInfo } from '../ui/showPrefersReducedMotionInfo';
import { createPrefersReducedMotion } from './createPrefersReducedMotion';

export const useReducedMotionSync = (
  setPrefersReducedMotion: (value: boolean) => void,
  setDisableAnimations: (value: boolean) => void,
) => {
  const owner = getOwner();
  const isPrefersReducedMotion = createPrefersReducedMotion();

  const handleEnableAnimations = () => {
    setDisableAnimations(false);
  };

  createEffect(
    on(isPrefersReducedMotion, (prefersReducedMotion) => {
      setPrefersReducedMotion(prefersReducedMotion);
      // Not read back from the store: a write is not seen there at once.
      setDisableAnimations(prefersReducedMotion);

      if (prefersReducedMotion) {
        showPrefersReducedMotionInfo(handleEnableAnimations, owner);
      }
    }),
  );
};
