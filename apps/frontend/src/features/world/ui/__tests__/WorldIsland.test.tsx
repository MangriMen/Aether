import { createSignal, flush, Show } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { WorldIsland } from '../WorldIsland';

vi.mock('@kobalte/core/color-mode', () => ({
  useColorMode: () => ({ colorMode: () => 'light' }),
}));

const draws = vi.fn();

// A context that takes every call and reports success: nothing is really drawn.
const gl = new Proxy(
  {},
  {
    get: (_, name: string) => {
      if (name === 'blitFramebuffer') {
        return draws;
      }

      if (name === 'isContextLost') {
        return () => false;
      }

      // Equals the constant of a complete framebuffer below.
      if (name === 'checkFramebufferStatus') {
        return () => 1;
      }

      return name === name.toUpperCase() ? 1 : () => true;
    },
  },
);

// Frames are run by hand: the island is drawn two frames after it is asked for.
const runFrames = () => {
  vi.advanceTimersToNextFrame();
  vi.advanceTimersToNextFrame();
  vi.advanceTimersToNextFrame();
};

const settle = async () => {
  flush();
  await Promise.resolve();
  flush();
};

describe('WorldIsland', () => {
  let getContext: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame'] });
    fakeLayout();
    vi.stubGlobal('WebGL2RenderingContext', class {});
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private callback: (entries: unknown[]) => void) {}
        observe() {
          queueMicrotask(() => this.callback([{ isIntersecting: true }]));
        }
        disconnect() {}
      },
    );
    getContext = vi.fn((type: string) =>
      type === 'webgl2' ? gl : { drawImage: () => {} },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      getContext as never,
    );
  });

  afterEach(() => {
    restoreLayout();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should_draw_on_one_context_and_drop_the_draw_of_an_island_that_left', async () => {
    const [seed, setSeed] = createSignal<number>();
    const { host } = renderWithLanguage(() => (
      <Show when={seed()} keyed>
        {(current) => (
          <WorldIsland
            seed={current}
            state='ready'
            secondsPlayed={0}
            progress={0}
          />
        )}
      </Show>
    ));

    const show = async (next: number | undefined) => {
      setSeed(next);
      await settle();
    };

    await show(1);
    runFrames();
    await show(undefined);
    await show(2);
    runFrames();

    expect(draws).toHaveBeenCalledTimes(2);
    expect(host.querySelectorAll('canvas')).toHaveLength(1);

    // Left before its frame has come.
    await show(3);
    await show(undefined);
    runFrames();

    expect(draws).toHaveBeenCalledTimes(2);
    expect(host.querySelector('canvas')).toBeNull();
    expect(
      getContext.mock.calls.filter(([type]) => type === 'webgl2'),
    ).toHaveLength(1);
  });
});
