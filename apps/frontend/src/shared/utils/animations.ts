/** Set on the document by the "no animations" switch; app.css reads it too. */
export const DISABLE_ANIMATIONS_ATTRIBUTE = 'data-disable-animations';

/** For animations run from a script, which the rule in app.css does not stop. */
export const areAnimationsDisabled = () =>
  document.documentElement.hasAttribute(DISABLE_ANIMATIONS_ATTRIBUTE);
