import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

export type UnlinkPackNoteProps = {
  instanceId: string;
};

/** In the question about unlinking: what an update of the modpack may still do to the file. */
export const UnlinkPackNote: Component<UnlinkPackNoteProps> = (props) => {
  const [{ t }] = useTranslation();
  const instance = useInstance(() => props.instanceId);

  return (
    <Show when={instance.data()?.packInfo}>
      <p class='shrink-0 pt-4 text-base text-muted-foreground'>
        {t('instance.unlinkSource.packNote')}
      </p>
    </Show>
  );
};
