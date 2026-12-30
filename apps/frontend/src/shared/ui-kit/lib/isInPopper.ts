/**
 * What has opened out of its place, such as a menu or a list: a press or Escape there is not one
 * outside what it opened from.
 */
export const POPPER_SELECTOR = '[data-popper-positioner]';

export const isInPopper = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest(POPPER_SELECTOR));
