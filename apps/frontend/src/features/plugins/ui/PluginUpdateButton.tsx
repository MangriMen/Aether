import type { ComponentProps } from '@solidjs/web';

import { createMemo, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import { useIsPluginBusy } from '../api/pluginStateQueries';
import {
  useCheckPluginUpdates,
  useIsRecheckingUpdates,
  useIsUpdatingPlugin,
  useUpdatesData,
} from '../api/pluginUpdateQueries';

export type PluginUpdateButtonProps = ComponentProps<'div'> & {
  plugin: Plugin;
  /** Asked to update to `tag`, the latest release. */
  onUpdate: (tag: string) => void;
};

/**
 * Update button shown in plugin details action bar.
 * Reads cached update data; user must click "Check for updates" to fetch.
 * The caller shows what the release asks for before updating; the core reloads an enabled plugin
 * itself once it is updated.
 */
export const PluginUpdateButton: Component<PluginUpdateButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const updates = useUpdatesData(pluginId);
  const checkUpdates = useCheckPluginUpdates();
  const isUpdating = useIsUpdatingPlugin(pluginId);
  const isBusy = useIsPluginBusy(pluginId);
  const isRechecking = useIsRecheckingUpdates(pluginId);
  const isChecking = () => checkUpdates.isPending || isRechecking();

  const hasChecked = createMemo(() => !isNil(updates()));
  const latestTag = createMemo(() => {
    const found = updates();

    return found?.hasUpdate ? (found.latestTag ?? null) : null;
  });

  const handleCheckUpdates = () => {
    void checkUpdates.mutate(pluginId());
  };

  const handleUpdate = () => {
    const tag = latestTag();

    if (tag) {
      props.onUpdate(tag);
    }
  };

  return (
    <>
      <Show when={!hasChecked()}>
        <Button
          size='sm'
          onClick={handleCheckUpdates}
          disabled={isChecking()}
          loading={isChecking()}
        >
          {t('plugins.checkUpdates')}
        </Button>
      </Show>

      <Show when={latestTag()}>
        <Button
          size='sm'
          onClick={handleUpdate}
          disabled={checkUpdates.isPending || isBusy()}
          loading={isUpdating()}
        >
          {t('plugins.update')}
        </Button>
      </Show>

      <Show when={hasChecked() && !latestTag()}>
        <Button
          size='sm'
          variant='ghost'
          onClick={handleCheckUpdates}
          disabled={checkUpdates.isPending}
          loading={checkUpdates.isPending}
        >
          {t('plugins.upToDate')}
        </Button>
      </Show>
    </>
  );
};
