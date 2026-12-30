import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type { WorldLook } from '../model/world';

import { useCubePicture } from '../lib/useCubePicture';

export type CubeCanvasProps = ComponentProps<'div'> & {
  look: WorldLook;
  onDrawError: () => void;
};

/** The box of a cube and the canvas its picture is put on. */
export const CubeCanvas: Component<CubeCanvasProps> = (props) => {
  const others = omit(props, 'look', 'onDrawError', 'class');

  const { setBox, setCanvas } = useCubePicture(
    () => props.look,
    () => props.onDrawError(),
  );

  return (
    <div
      ref={setBox}
      // The name of the instance is beside it: the cube says nothing more.
      aria-hidden='true'
      class={cn('relative size-16', props.class)}
      {...others}
    >
      <canvas ref={setCanvas} class='inset-0 absolute size-full' />
    </div>
  );
};
