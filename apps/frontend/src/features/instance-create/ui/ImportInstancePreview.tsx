import type { Component } from 'solid-js';

import { getWorldColor, WorldCube } from '@/features/world';
import { useTranslation } from '@/shared/i18n';

import { PLAIN_CUBE_SEED } from '../model/plainCube';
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
      color={getWorldColor(PLAIN_CUBE_SEED)}
      title={t('createInstance.fromFile') ?? ''}
      subtitle={t('createInstance.fromFileHint') ?? ''}
    >
      <WorldCube
        class={props.pictureClass}
        seed={PLAIN_CUBE_SEED}
        state='absent'
        secondsPlayed={0}
        progress={null}
      />
    </CreatePanel>
  );
};
