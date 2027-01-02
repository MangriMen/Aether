import { type Component, omit, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Image, type ImageProps } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstanceCubeSource } from '../model/instanceIconProps';

import { InstanceCube } from './InstanceCube';

export type InstanceIconProps = Omit<ImageProps, 'id'> &
  InstanceCubeSource & {
    /** Damaged: the cube is cracked. */
    isBroken?: boolean;
  };

/**
 * The picture of an instance: its own, else the cube of its world. Without an `id` there is no
 * world yet, and a plain icon stands in.
 */
export const InstanceIcon: Component<InstanceIconProps> = (props) => {
  const others = omit(
    props,
    'class',
    'src',
    'alt',
    'imgClass',
    'id',
    'cubeSeed',
    'installStage',
    'timePlayed',
    'isBroken',
  );
  const [{ t }] = useTranslation();

  const rootClass = () =>
    cn('aspect-square min-w-0 shrink-0 overflow-hidden', props.class);

  return (
    <Show
      when={props.src ? undefined : props.id}
      fallback={
        <Image
          src={props.src}
          alt={props.alt ?? t('instance.icon')}
          class={rootClass()}
          imgClass='object-contain'
          {...others}
        />
      }
    >
      {(id) => (
        <InstanceCube
          id={id()}
          cubeSeed={props.cubeSeed}
          installStage={props.installStage}
          timePlayed={props.timePlayed}
          isBroken={props.isBroken}
          class={rootClass()}
          {...others}
        />
      )}
    </Show>
  );
};
