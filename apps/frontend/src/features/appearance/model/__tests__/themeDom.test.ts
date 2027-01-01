import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAnimationDisabledToDocument } from '../themeDom';

const ATTRIBUTE = 'data-disable-animations';

const animation = (iterations: number, animationName?: string) => ({
  ...(animationName && { animationName }),
  effect: { getComputedTiming: () => ({ iterations }) },
  finish: vi.fn(),
});

afterEach(() => {
  document.documentElement.removeAttribute(ATTRIBUTE);
  delete (document as { getAnimations?: unknown }).getAnimations;
});

describe('setAnimationDisabledToDocument', () => {
  it('should_finish_only_ending_css_animations_when_animations_are_enabled_again', () => {
    const opening = animation(1, 'content-show');
    const spinner = animation(Infinity, 'spin');
    const scripted = animation(1);
    document.getAnimations = () =>
      [opening, spinner, scripted] as unknown as Animation[];

    setAnimationDisabledToDocument(ATTRIBUTE, true);
    setAnimationDisabledToDocument(ATTRIBUTE, false);

    expect(opening.finish).toHaveBeenCalledOnce();
    expect(spinner.finish).not.toHaveBeenCalled();
    expect(scripted.finish).not.toHaveBeenCalled();
  });
});
