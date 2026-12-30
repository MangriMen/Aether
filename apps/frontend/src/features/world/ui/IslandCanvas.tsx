import type { Component } from 'solid-js';

import type { WorldLook } from '../model/world';

import { useIslandPicture } from '../lib/useIslandPicture';

export type IslandCanvasProps = {
  look: WorldLook;
  onDrawError: () => void;
};

/** The canvas the picture of an island is put on; it fills the slot around it. */
export const IslandCanvas: Component<IslandCanvasProps> = (props) => {
  const { setBox, setCanvas } = useIslandPicture(
    () => props.look,
    () => props.onDrawError(),
  );

  return (
    <div ref={setBox} class='inset-0 absolute'>
      {/* While the box is being resized the old picture stretches without distortion. */}
      <canvas
        ref={setCanvas}
        class='inset-0 absolute size-full object-contain'
      />
    </div>
  );
};
