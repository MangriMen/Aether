import { createEffect, getOwner, untrack } from 'solid-js';

import type { ThemeContextValue } from '../model/themeContext';

import { showPrefersReducedMotionInfo } from '../ui/showPrefersReducedMotionInfo';
import { createPrefersReducedMotion } from './createPrefersReducedMotion';

export const useReducedMotionSync = (
  state: ThemeContextValue,
  setPrefersReducedMotion: (value: boolean) => void,
  setDisableAnimations: (value: boolean) => void,
) => {
  const owner = getOwner();
  const isPrefersReducedMotion = createPrefersReducedMotion();

  const handleEnableAnimations = () => {
    setDisableAnimations(false);
  };

  createEffect(isPrefersReducedMotion, (prefersReducedMotion) => {
    // Read before the writes below: a write is not seen in the store at once.
    const stored = untrack(() => ({
      prefersReducedMotion: state.prefersReducedMotion,
      disableAnimations: state.disableAnimations,
    }));

    // The stored preference is the one of the last run: only a change of it may override what the
    // user has chosen since.
    const isChanged = prefersReducedMotion !== stored.prefersReducedMotion;

    if (isChanged) {
      setPrefersReducedMotion(prefersReducedMotion);
      setDisableAnimations(prefersReducedMotion);
    }

    if (prefersReducedMotion && (isChanged || stored.disableAnimations)) {
      showPrefersReducedMotionInfo(handleEnableAnimations, owner);
    }
  });
};
