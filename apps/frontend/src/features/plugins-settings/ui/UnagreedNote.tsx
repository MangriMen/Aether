import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { AccessMark } from '../model/unagreedAccess';

export type UnagreedNoteProps = {
  mark: AccessMark | undefined;
  class?: string;
};

/** Marks an entry of the settings the plugin does not get, or not all of. */
export const UnagreedNote: Component<UnagreedNoteProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Show when={props.mark}>
      {(mark) => (
        <span
          class={cn('px-2 text-sm text-warning-soft-foreground', props.class)}
        >
          {t(`pluginSettings.unagreed.${mark()}`)}
        </span>
      )}
    </Show>
  );
};
