import {
  createEffect,
  createSignal,
  onCleanup,
  useContext,
  type Accessor,
} from 'solid-js';

import { getTurnTarget } from '../model/islandTurn';
import { WorldTurnContext } from '../model/worldMotion';
import { useIslandRenderer } from './useIslandRenderer';

// A press that shakes by less is a press, not a drag.
const DRAG_PX = 3;

type BoxEvent = PointerEvent & { currentTarget: HTMLElement };

interface Press {
  pointerId: number;
  x: number;
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  isDragged: boolean;
}

/**
 * Turns the island on the canvas after the mouse that drags it, and lets it go back. Only
 * the mouse: a finger or a pen on the island scrolls the page as anywhere else.
 */
export const useIslandTurn = (
  canvas: Accessor<HTMLCanvasElement | undefined>,
) => {
  const renderer = useIslandRenderer();
  const isAllowed = useContext(WorldTurnContext);
  const [isOver, setIsOver] = createSignal(false);
  const [isHeld, setIsHeld] = createSignal(false);
  // Read back at once by the handlers, which a signal would not be.
  let press: Press | undefined;

  const forget = (): Press | undefined => {
    const ended = press;
    press = undefined;
    window.removeEventListener('blur', end);

    if (ended?.box.hasPointerCapture?.(ended.pointerId)) {
      ended.box.releasePointerCapture(ended.pointerId);
    }

    return ended;
  };

  const end = (): void => {
    const ended = forget();

    if (ended) {
      setIsHeld(false);
      setIsOver(false);
      renderer.release(ended.canvas);
    }
  };

  const isPointedAt = (event: BoxEvent, target: HTMLCanvasElement): boolean => {
    if (!isAllowed() || !renderer.canTurn()) {
      return false;
    }

    const box = event.currentTarget.getBoundingClientRect();

    return renderer.isOn(
      target,
      event.clientX - box.left,
      event.clientY - box.top,
    );
  };

  const drag = (event: BoxEvent, held: Press): void => {
    // Released where the page was not told of it.
    if (!(event.buttons & 1)) {
      end();

      return;
    }

    const dx = event.clientX - held.x;

    if (!held.isDragged && Math.abs(dx) < DRAG_PX) {
      return;
    }

    held.isDragged = true;

    if (!renderer.turn(held.canvas, getTurnTarget(dx), end)) {
      end();
    }
  };

  // A finger beside the mouse that holds the island has no say in what the mouse does.
  const isOther = (event: PointerEvent): boolean =>
    !!press && event.pointerId !== press.pointerId;

  const endFor = (event: PointerEvent): void => {
    if (!isOther(event)) {
      end();
    }
  };

  // Forbidding the turn puts the island back at once, whoever holds it.
  createEffect(
    () => (isAllowed() ? undefined : canvas()),
    (still) => {
      if (still) {
        end();
        renderer.resetTurn(still);
      }
    },
  );

  // The canvas takes its motion away itself; nothing here is to be written while it goes.
  onCleanup(() => {
    forget();
  });

  return {
    isAllowed,
    isOver,
    isHeld,
    handlers: {
      onPointerDown: (event: BoxEvent) => {
        const target = canvas();

        // With Ctrl it is a right click on macOS.
        if (
          event.pointerType !== 'mouse' ||
          event.button !== 0 ||
          event.ctrlKey ||
          !target ||
          !isPointedAt(event, target)
        ) {
          return;
        }

        press = {
          pointerId: event.pointerId,
          x: event.clientX,
          box: event.currentTarget,
          canvas: target,
          isDragged: false,
        };
        // Moves and the release come here from outside the window too.
        event.currentTarget.setPointerCapture?.(event.pointerId);
        window.addEventListener('blur', end);
        setIsHeld(true);
      },
      onPointerMove: (event: BoxEvent) => {
        if (isOther(event)) {
          return;
        }

        if (press) {
          drag(event, press);

          return;
        }

        const target = canvas();
        setIsOver(
          event.pointerType === 'mouse' &&
            !event.buttons &&
            !!target &&
            isPointedAt(event, target),
        );
      },
      onPointerUp: (event: BoxEvent) => {
        if (event.button === 0) {
          endFor(event);
        }
      },
      onPointerCancel: endFor,
      onLostPointerCapture: endFor,
      onPointerLeave: () => {
        setIsOver(false);
      },
    },
  };
};
