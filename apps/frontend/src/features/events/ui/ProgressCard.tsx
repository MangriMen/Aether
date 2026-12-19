import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconClose from '~icons/mdi/close';
import { createMemo, Show, splitProps } from 'solid-js';

import { getTranslatedError } from '@/features/errors';
import { formatBytes } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  IconButton,
  Progress,
  useIsOverflow,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { ProgressEvent } from '../model/progressEvent';

import { cancelProgress } from '../api/cancelProgress';
import { formatProgressBytes } from '../model/progressBytes';

export type ProgressCardProps = ComponentProps<'div'> & {
  payload: ProgressEvent;
  /** `sm` is a tight single-row variant for nested bars. */
  size?: 'default' | 'sm';
};

export const ProgressCard: Component<ProgressCardProps> = (props) => {
  const [local, others] = splitProps(props, ['payload', 'size', 'class']);

  const [{ t, locale }] = useTranslation();

  const clampedValue = createMemo(() => local.payload.fraction ?? 1);

  const ownTitle = createMemo(() => {
    switch (local.payload.event.type) {
      case 'java_download':
        return t('events.javaDownloading', {
          version: local.payload.event.version,
        });
      case 'minecraft_version_download':
        return t('events.minecraftDownloading', {
          version: local.payload.event.version,
        });
      case 'minecraft_assets_download':
        return t('events.minecraftAssets', {
          count: local.payload.event.fileCount,
        });
      case 'file_download':
        return local.payload.event.fileName;
      case 'minecraft_download':
        return t('events.gameInstalling');
      case 'instance_update':
      case 'zip_extract':
        return local.payload.event.instanceName;
      case 'pack_download':
        return t('events.installing', { name: local.payload.event.packName });
      case 'pack_file_download':
        return local.payload.event.packName;
      case 'plugin_download':
        return t('events.pluginDownload', {
          name: local.payload.event.pluginName,
        });
      case 'launcher_update':
        return t('events.launcherUpdating', {
          version: local.payload.event.version,
        });
      // default: {
      //   const _exhaustiveCheck: never = local.payload.event.type;
      //   return _exhaustiveCheck;
      // }
    }
  });

  // A mirror shows a shared download its install waits on.
  const title = createMemo(() =>
    local.payload.mirrorOf === null
      ? ownTitle()
      : t('events.waitingFor', { name: ownTitle() ?? '' }),
  );

  const message = createMemo(() => {
    const { status, stage, event } = local.payload;

    if (status.type === 'failed') {
      return getTranslatedError(status.error, t);
    }

    if (status.type === 'done') {
      return t('events.completed');
    }

    if (status.type === 'cancelled') {
      return t('events.cancelled');
    }

    if (local.payload.cancel === 'requested') {
      return t('events.cancelling');
    }

    if (event.type === 'launcher_update') {
      return t(`update.events.phase.${event.phase}`);
    }

    return stage ? t(`events.stage.${stage}`) : local.payload.message;
  });

  const isError = createMemo(
    () =>
      local.payload.status.type === 'failed' ||
      (local.payload.event.type === 'launcher_update' &&
        local.payload.event.phase === 'error'),
  );

  const [isTitleOverflowed, titleRef, updateTitleOverflow] = useIsOverflow();

  const percentStr = createMemo(() => `${Math.round(clampedValue() * 100)}%`);

  // Neither says anything then: a plugin reports no steps, and while the plan is resolved
  // (a pack's archive downloads) the bar has none to count yet.
  const showsPercent = createMemo(
    () =>
      local.payload.stage !== 'by_plugin' &&
      local.payload.stage !== 'preparing',
  );

  const bytesStr = createMemo(() =>
    formatProgressBytes(local.payload, {
      formatSize: (bytes) => formatBytes(bytes, locale()),
      // A fixed fraction keeps the speed from jumping between "3 MB/s" and "3.1 MB/s".
      formatSpeed: (speed) =>
        t('events.perSecond', {
          size: formatBytes(speed, locale(), { fractionDigits: 1 }),
        }) ?? '',
    }),
  );

  const isSmall = () => local.size === 'sm';

  // Shown while the work runs; it stays, disabled, once the work can no longer stop.
  const cancelState = createMemo(() =>
    local.payload.status.type === 'running' ? local.payload.cancel : null,
  );

  const cancelLabel = createMemo(() => {
    switch (cancelState()) {
      case 'requested':
        return t('events.cancelling');
      case 'closed':
        return t('events.cannotCancel');
      default:
        return t('events.cancel');
    }
  });

  // A compact bar that is over drops its track and fades, so it stays in its place as a line.
  const isSettled = createMemo(
    () =>
      isSmall() &&
      (local.payload.status.type === 'done' ||
        local.payload.status.type === 'cancelled'),
  );

  // Compact cards only spend a line on what needs attention.
  const showMessage = createMemo(
    () =>
      !isSmall() ||
      isError() ||
      local.payload.status.type === 'cancelled' ||
      local.payload.mirrorOf !== null,
  );

  return (
    <div
      class={cn(
        'flex flex-col',
        isSmall() ? 'gap-1' : 'gap-2',
        { 'opacity-60': isSettled() },
        local.class,
      )}
      {...others}
    >
      <div class='gap-4 flex items-center justify-between'>
        <CombinedTooltip
          label={title() ?? ''}
          as='span'
          ref={titleRef}
          onPointerEnter={updateTitleOverflow}
          disableTooltip={!isTitleOverflowed()}
          class={cn('truncate', isSmall() ? 'text-sm' : 'font-bold')}
        >
          {title()}
        </CombinedTooltip>
        <span
          class={cn(
            'text-muted-foreground gap-2 flex shrink-0 items-center tabular-nums',
            { 'text-xs': isSmall() },
          )}
        >
          <Show when={isSmall() && bytesStr()}>
            <span>{bytesStr()}</span>
          </Show>
          <Show when={showsPercent()}>{percentStr()}</Show>
          <Show when={cancelState()}>
            {(state) => (
              <CombinedTooltip
                label={cancelLabel() ?? ''}
                aria-label={cancelLabel() ?? ''}
                as={IconButton}
                variant='ghost'
                size='sm'
                icon={IconClose}
                loading={state() === 'requested'}
                disabled={state() !== 'open'}
                onClick={() => cancelProgress(local.payload.progressBarId)}
              />
            )}
          </Show>
        </span>
      </div>

      <Show when={!isSettled()}>
        <Progress
          class={cn({ '[&>div]:h-1': isSmall() })}
          variant={isError() ? 'error' : undefined}
          value={clampedValue()}
          minValue={0}
          maxValue={1}
        />
      </Show>

      <Show when={showMessage() || (!isSmall() && bytesStr())}>
        <div class='gap-4 flex items-center justify-between'>
          <span
            class={cn('text-sm min-w-0 truncate', {
              'text-destructive': local.payload.status.type === 'failed',
              'text-muted-foreground': local.payload.status.type !== 'failed',
            })}
          >
            <Show when={showMessage()}>{message()}</Show>
          </span>
          <Show when={!isSmall() && bytesStr()}>
            <span class='text-sm text-muted-foreground shrink-0 tabular-nums'>
              {bytesStr()}
            </span>
          </Show>
        </div>
      </Show>
    </div>
  );
};
