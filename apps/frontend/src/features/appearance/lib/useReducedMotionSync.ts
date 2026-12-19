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
      // Animations follow the preference, so they are off here exactly when it asks for less
      // motion; the store is not read back, a write is not seen at once everywhere.
      setDisableAnimations(prefersReducedMotion);

      if (prefersReducedMotion) {
        showPrefersReducedMotionInfo(handleEnableAnimations, owner);
      }
    }),
  );
};
