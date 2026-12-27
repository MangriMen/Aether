import { createUniqueId, Show, type Component } from 'solid-js';

import {
  ContentVersionTypeBadge,
  type ContentVersion,
} from '@/features/content';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatRelativeTime, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type PackVersionRowProps = {
  version: ContentVersion;
  isInstalled: boolean;
  disabled: boolean;
  onChoose: () => void;
};

export const PackVersionRow: Component<PackVersionRowProps> = (props) => {
  const [{ t, locale }] = useTranslation();

  const gameId = createUniqueId();

  const game = () =>
    [
      props.version.gameVersions.join(', '),
      props.version.loaders
        .map((loader) => MOD_LOADER_NAMES[loader])
        .join(', '),
    ]
      .filter(Boolean)
      .join(' · ');

  const action = () =>
    props.isInstalled
      ? t('instance.instanceSettings.reinstall')
      : t('common.install');

  return (
    <li
      class='gap-3 py-1.5 pr-1 flex items-center'
      aria-current={props.isInstalled ? 'true' : undefined}
    >
      <ContentVersionTypeBadge
        class='shrink-0'
        type={props.version.versionType}
        title={t(`contentVersion.channels.${props.version.versionType}`)}
      />
      <div class='min-w-0 text-sm flex grow flex-col'>
        <span class='font-medium wrap-anywhere'>
          {props.version.versionNumber}
          <Show when={props.isInstalled}>
            <span class='font-normal text-muted-foreground'>
              {' · '}
              {t('instance.instanceSettings.versionInstalled')}
            </span>
          </Show>
        </span>
        <span id={gameId} class='text-muted-foreground'>
          {game()}
        </span>
        <span
          class='text-xs text-muted-foreground'
          title={formatTime(props.version.datePublished, locale())}
        >
          {formatRelativeTime(props.version.datePublished, locale())}
        </span>
      </div>
      <Button
        class='shrink-0'
        size='sm'
        variant='secondary'
        aria-label={`${action()}: ${props.version.versionNumber}`}
        // A pack may give one number to its versions for several games.
        aria-describedby={gameId}
        disabled={props.disabled}
        onClick={() => props.onChoose()}
      >
        {action()}
      </Button>
    </li>
  );
};
