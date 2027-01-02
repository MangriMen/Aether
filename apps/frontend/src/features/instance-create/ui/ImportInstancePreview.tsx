import type { Component } from 'solid-js';

import { getWorldColor, PLAIN_WORLD_SEED, WorldCube } from '@/features/world';
import { useTranslation } from '@/shared/i18n';

import { CreatePanel } from './CreatePanel';

export type ImportInstancePreviewProps = {
  pictureClass: string;
  class?: string;
};

/** The frame of a cube: what an instance from a file will be is not known yet. */
export const ImportInstancePreview: Component<ImportInstancePreviewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <CreatePanel
      class={props.class}
      color={getWorldColor(PLAIN_WORLD_SEED)}
      title={t('createInstance.fromFile') ?? ''}
      subtitle={t('createInstance.fromFileHint') ?? ''}
    >
      <WorldCube
        class={props.pictureClass}
        seed={PLAIN_WORLD_SEED}
        state='absent'
        secondsPlayed={0}
        progress={null}
      />
    </CreatePanel>
  );
};
