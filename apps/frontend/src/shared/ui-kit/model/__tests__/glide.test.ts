import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { DISABLE_ANIMATIONS_ATTRIBUTE } from '../../../utils';
import {
  GLIDE_REACH_PX,
  GLIDE_WARM_MS,
  glideIn,
  type GlideGroup,
} from '../glide';

const contentAt = (x: number) => {
  const element = document.createElement('div');
  const box = document.createElement('div');
  box.append(element);
  box.getBoundingClientRect = () => new DOMRect(x, 0, 40, 20);
  const animate = vi.fn();
  element.animate = animate;
  return { element, animate };
};

const show = (x: number, group: GlideGroup = 'tooltip') => {
  const content = contentAt(x);
  const hide = glideIn(content.element, group);
  vi.advanceTimersToNextFrame();
  return { ...content, hide };
};

describe('glideIn', () => {
  // One clock for all the tests: what was shown last is remembered between them.
  beforeAll(() => {
    vi.useFakeTimers();
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    // The one shown last must not be a neighbour of the next test's first one.
    vi.advanceTimersByTime(GLIDE_WARM_MS + 1);
    document.documentElement.removeAttribute(DISABLE_ANIMATIONS_ATTRIBUTE);
  });

  it('moves from the place of a neighbour, without the fade', () => {
    show(100).hide();

    const next = show(150);

    expect(next.animate).toHaveBeenCalledWith(
      [{ translate: '-50px 0px' }, { translate: '0 0' }],
      expect.anything(),
    );
    expect(next.element.style.animation).toBe('none');
  });

  it('starts where the one before is seen when its move is not over', () => {
    show(100).hide();
    const halfway = contentAt(150);
    halfway.animate.mockReturnValue({
      effect: { getComputedTiming: () => ({ progress: 0.5 }) },
    });
    const hide = glideIn(halfway.element, 'tooltip');
    vi.advanceTimersToNextFrame();
    hide();

    expect(show(200).animate).toHaveBeenCalledWith(
      [{ translate: '-75px 0px' }, { translate: '0 0' }],
      expect.anything(),
    );
  });

  it('moves again when closed content is opened as it is', async () => {
    const first = show(100);
    first.element.setAttribute('data-closed', '');
    await Promise.resolve();
    show(150).hide();

    first.element.removeAttribute('data-closed');
    await Promise.resolve();
    vi.advanceTimersToNextFrame();

    expect(first.animate).toHaveBeenCalledWith(
      [{ translate: '50px 0px' }, { translate: '0 0' }],
      expect.anything(),
    );
    first.hide();
  });

  it('does not move from content of another kind', () => {
    show(100).hide();

    expect(show(150, 'card').animate).not.toHaveBeenCalled();
  });

  it('appears as usual out of reach of the one before', () => {
    show(100).hide();

    const next = show(101 + GLIDE_REACH_PX);

    expect(next.animate).not.toHaveBeenCalled();
    expect(next.element.style.animation).toBe('');
  });

  it('appears as usual long after the one before', () => {
    show(100).hide();
    vi.advanceTimersByTime(GLIDE_WARM_MS + 1);

    const next = show(150);

    expect(next.animate).not.toHaveBeenCalled();
    expect(next.element.style.animation).toBe('');
  });

  it('does not move with animations off', () => {
    document.documentElement.setAttribute(DISABLE_ANIMATIONS_ATTRIBUTE, 'true');
    show(100).hide();

    expect(show(150).animate).not.toHaveBeenCalled();
  });
});
