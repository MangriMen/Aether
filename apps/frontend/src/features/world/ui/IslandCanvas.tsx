import type { Component } from 'solid-js';

import { cn } from '@/shared/utils';

import type { WorldLook } from '../model/world';

import { useIslandPicture } from '../lib/useIslandPicture';
import { useIslandTurn } from '../lib/useIslandTurn';

export type IslandCanvasProps = {
  look: WorldLook;
  onDrawError: () => void;
};

/** The canvas the picture of an island is put on; it fills the slot around it. */
export const IslandCanvas: Component<IslandCanvasProps> = (props) => {
  const { canvas, setBox, setCanvas } = useIslandPicture(
    () => props.look,
    () => props.onDrawError(),
  );
  const turn = useIslandTurn(canvas);

  return (
    <div
      ref={setBox}
      class={cn('inset-0 absolute', {
        // Takes the pointer only where there is something to do with it.
        'pointer-events-auto select-none': turn.isAllowed(),
        'cursor-grab': turn.isOver() && !turn.isHeld(),
        'cursor-grabbing': turn.isHeld(),
      })}
      {...turn.handlers}
    >
      {/* While the box is being resized the old picture stretches without distortion. */}
      <canvas
        ref={setCanvas}
        class='inset-0 absolute size-full object-contain'
      />
    </div>
  );
};
