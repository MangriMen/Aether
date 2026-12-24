import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import { formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { UpdateStatus } from '../model/update';

export interface UpdateDescriptionProps extends ComponentProps<'div'> {
  isUpdateAvailable: boolean;
  /** The first check is under way: there is nothing to say about updates yet. */
  isChecking?: boolean;
  /** The last check failed, so "no updates" would be a guess. */
  isFailed?: boolean;
  update: UpdateStatus | null | undefined;
}

export const UpdateDescription: Component<UpdateDescriptionProps> = (props) => {
  const others = omit(
    props,
    'isUpdateAvailable',
    'isChecking',
    'isFailed',
    'update',
    'class',
  );

  const [{ t, locale }] = useTranslation();

  const version = createMemo(() => props.update?.version);
  const date = createMemo(() =>
    props.update?.date ? formatTime(props.update.date, locale()) : undefined,
  );

  return (
    <Show
      when={props.isUpdateAvailable}
      fallback={
        <Show
          when={!props.isChecking}
          fallback={t('settings.checkForUpdatesDescriptionChecking')}
        >
          {props.isFailed
            ? t('settings.checkForUpdatesDescriptionFailed')
            : t('settings.checkForUpdatesDescriptionNoUpdates')}
        </Show>
      }
    >
      <div class={cn('gap-0.5 flex flex-col', props.class)} {...others}>
        {t('settings.checkForUpdatesDescription')}
        <Show when={version()}>
          {(version) => (
            <span>
              {t('common.version')}: {version()}
            </span>
          )}
        </Show>
        <Show when={date()}>
          {(date) => (
            <span>
              {t('settings.releaseDate')}: {date()}
            </span>
          )}
        </Show>
      </div>
    </Show>
  );
};
