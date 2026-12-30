import type { Component } from 'solid-js';

import { InstanceActionButton, type Instance } from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { HoverCardContent } from '@/shared/ui-kit';

export type RecentInstanceCardProps = {
  instance: Instance;
  /** What goes on with it; when nothing does, the card says when it was played. */
  stateText: string | undefined;
  ref: (element: HTMLElement) => void;
  onFocusOut: (event: FocusEvent) => void;
  onPlayKeyDown: (event: KeyboardEvent) => void;
  returnFocusTo: () => HTMLElement | undefined;
};

/** The card beside a row of the collapsed sidebar. */
export const RecentInstanceCard: Component<RecentInstanceCardProps> = (
  props,
) => {
  const [{ t, locale }] = useTranslation();

  const playedText = () =>
    props.instance.lastPlayed
      ? t('instance.lastPlayed', {
          date: formatRelativeTime(props.instance.lastPlayed, locale()),
        })
      : t('instance.neverPlayed');

  return (
    <HoverCardContent
      ref={props.ref}
      class='gap-3 flex items-center'
      onFocusOut={props.onFocusOut}
    >
      <div class='min-w-0 max-w-60 flex flex-col'>
        <span class='truncate font-medium'>{props.instance.name}</span>
        <span class='text-sm text-muted-foreground'>
          {MOD_LOADER_NAMES[props.instance.loader]} {props.instance.gameVersion}
        </span>
        <span class='text-sm text-muted-foreground first-letter:uppercase'>
          {props.stateText ?? playedText()}
        </span>
      </div>
      <InstanceActionButton
        instance={props.instance}
        data-recent-play=''
        onKeyDown={props.onPlayKeyDown}
        returnFocusTo={props.returnFocusTo}
      />
    </HoverCardContent>
  );
};
