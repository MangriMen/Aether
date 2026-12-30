import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { WorldMotionContext, WorldTurnContext } from '../../model/worldMotion';
import { WorldIsland } from '../WorldIsland';

vi.mock('@kobalte/core/color-mode', () => ({
  useColorMode: () => ({ colorMode: () => 'light' }),
}));

const blits = vi.fn();
// The colors of every frame drawn, the only thing here that tells worlds apart.
const palettes: Float32Array[] = [];
const rights: number[] = [];

// A context that takes every call and reports success: nothing is really drawn.
const gl = new Proxy(
  {},
  {
    get: (_, name: string) => {
      if (name === 'blitFramebuffer') {
        return blits;
      }

      // Uniforms are told apart by their names.
      if (name === 'getUniformLocation') {
        return (_program: unknown, uniform: string) => uniform;
      }

      // The way to the right of the viewer: how far the island is turned.
      if (name === 'uniform3f') {
        return (location: string, x: number) => {
          if (location === 'cx') {
            rights.push(x);
          }
        };
      }

      if (name === 'uniform3fv') {
        return (_location: unknown, value: Float32Array) => {
          palettes.push(value);
        };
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

const settle = async () => {
  flush();
  await Promise.resolve();
  flush();
};

/** Runs frames until none is asked for. */
const runFrames = (count = 80) => {
  for (let frame = 0; frame < count; frame++) {
    vi.advanceTimersToNextFrame();
  }
};

/** The colors the last frame drawn showed: of the first look standing, of the second moving. */
const lastColors = () => Array.from(palettes.at(-1)!.subarray(0, 120));

describe('WorldIsland in motion', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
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
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      type: string,
    ) => (type === 'webgl2' ? gl : { drawImage: () => {} })) as never);
  });

  afterEach(() => {
    restoreLayout();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const mount = (isMoving: boolean) => {
    const [seed, setSeed] = createSignal(1);
    renderWithLanguage(() => (
      <WorldMotionContext value={() => isMoving}>
        <WorldIsland
          seed={seed()}
          state='ready'
          secondsPlayed={0}
          progress={0}
        />
      </WorldMotionContext>
    ));

    return async (next: number) => {
      setSeed(next);
      await settle();
    };
  };

  const stillColors = async (seed: number) => {
    const { composeIsland } = await import('../../model/islandScene');
    const { colors } = composeIsland({
      seed,
      secondsPlayed: 0,
      state: 'ready',
      progress: 0,
      isNight: false,
    });

    return Array.from(colors.subarray(0, 120));
  };

  it('should_move_to_the_world_asked_for_last_and_then_stop', async () => {
    const show = mount(true);
    await settle();
    runFrames(5);
    expect(blits).toHaveBeenCalledTimes(1);

    await show(2);
    runFrames(5);
    await show(3);
    runFrames();

    const drawn = blits.mock.calls.length;
    // Many frames of the motion, not one picture of each world.
    expect(drawn).toBeGreaterThan(10);
    expect(lastColors()).toEqual(await stillColors(3));

    runFrames();
    expect(blits).toHaveBeenCalledTimes(drawn);
  });

  it('should_bring_a_turned_island_back_when_the_pointer_is_cancelled', async () => {
    const { host } = renderWithLanguage(() => (
      <WorldTurnContext value={() => true}>
        <WorldIsland seed={1} state='ready' secondsPlayed={0} progress={0} />
      </WorldTurnContext>
    ));
    await settle();
    runFrames(5);
    const standing = rights.at(-1)!;
    const box = host.querySelector('canvas')!.parentElement!;
    // jsdom knows no pointer that is down, and would refuse to capture it.
    box.setPointerCapture = () => {};
    box.hasPointerCapture = () => false;

    const point = (type: string, x: number) => {
      box.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: 'mouse',
          button: 0,
          buttons: 1,
          // The middle of the slot, where the ground of the island is.
          clientX: x,
          clientY: 100,
        }),
      );
      flush();
    };

    point('pointerdown', 90);
    point('pointermove', -10);
    runFrames();
    expect(Math.abs(rights.at(-1)! - standing)).toBeGreaterThan(0.2);

    point('pointercancel', -10);
    runFrames();
    expect(rights.at(-1)).toBeCloseTo(standing, 2);

    const drawn = blits.mock.calls.length;
    runFrames();
    expect(blits).toHaveBeenCalledTimes(drawn);
  });

  it('should_draw_one_picture_where_the_motion_is_not_allowed', async () => {
    const show = mount(false);
    await settle();
    runFrames(5);
    blits.mockClear();

    await show(4);
    runFrames();

    expect(blits).toHaveBeenCalledTimes(1);
    expect(lastColors()).toEqual(await stillColors(4));
  });
});
