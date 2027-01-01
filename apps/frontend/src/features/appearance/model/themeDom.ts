import type { Theme } from './theme';

export const setThemeToDocument = (attribute: string, theme: Theme): void => {
  document.documentElement.setAttribute(attribute, theme);
};

export const setTransparencyToDocument = (
  property: string,
  transparency: number,
) => {
  document.documentElement.style.setProperty(property, transparency.toString());
};

export const setFontSansToDocument = (
  property: string,
  fontSans: string | undefined,
) => {
  if (fontSans === undefined) {
    document.documentElement.style.removeProperty(property);
  } else {
    document.documentElement.style.setProperty(property, fontSans);
  }
};

export const setAnimationDisabledToDocument = (
  attribute: string,
  disableAnimations: boolean,
) => {
  if (disableAnimations) {
    document.documentElement.setAttribute(attribute, 'true');
  } else if (document.documentElement.hasAttribute(attribute)) {
    document.documentElement.removeAttribute(attribute);
    finishRestartedAnimations();
  }
};

/**
 * Animations that were switched off start over when they are back: an open dialog would appear
 * again. Those that end are taken to their end; endless ones, a spinner, go on.
 */
const finishRestartedAnimations = () => {
  for (const animation of document.getAnimations?.() ?? []) {
    // Only those of a CSS rule have a name.
    if (
      'animationName' in animation &&
      animation.effect?.getComputedTiming().iterations !== Infinity
    ) {
      animation.finish();
    }
  }
};
