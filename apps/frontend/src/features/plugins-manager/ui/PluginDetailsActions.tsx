import type { ComponentProps } from '@solidjs/web';

import IconMdiDelete from '~icons/mdi/delete';
import { createMemo, createSignal, Show, type Component, omit } from 'solid-js';

import {
  PluginUpdateButton,
  PluginUpdateDialog,
  TogglePluginButton,
  useIsPluginBusy,
  useUpdatesData,
  type Plugin,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { Button, Separator } from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import { useRemovePluginWithConfirmation } from '../lib/useRemovePluginWithConfirmation';
import { PluginVersionDropdown } from './PluginVersionDropdown';

export type PluginDetailsActionsProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginDetailsActions: Component<PluginDetailsActionsProps> = (
  props,
) => {
  const others = omit(props, 'plugin', 'class');
  const [{ t }] = useTranslation();

  const pluginId = () => props.plugin.manifest.metadata.id;

  const removePlugin = useRemovePluginWithConfirmation();
  const isBusy = useIsPluginBusy(pluginId);

  // The release the update dialog shows; null while it is closed.
  const [updateTag, setUpdateTag] = createSignal<string | null>(null);

  const handleRemove = () => {
    void removePlugin(props.plugin);
  };

  const updates = useUpdatesData(pluginId);
  const hasChecked = createMemo(() => !isNil(updates()));

  return (
    <div
      class={cn('gap-2 flex flex-wrap items-center', props.class)}
      {...others}
    >
      <PluginUpdateButton plugin={props.plugin} onUpdate={setUpdateTag} />
      <TogglePluginButton plugin={props.plugin} />

      <div class='rounded-md flex overflow-hidden border'>
        {/* The outer corners follow the box inside its border, or it cuts the focus ring. */}
        <Button
          variant='destructive'
          size='sm'
          class={cn('rounded-[calc(var(--radius-md)-1px)]', {
            'border-0 rounded-r-none': hasChecked(),
          })}
          leadingIcon={IconMdiDelete}
          onClick={handleRemove}
          disabled={isBusy()}
        >
          {t('common.remove')}
        </Button>
        <Show when={hasChecked()}>
          <Separator orientation='vertical' />
        </Show>
        <PluginVersionDropdown
          plugin={props.plugin}
          onSelectVersion={setUpdateTag}
        />
      </div>

      {/* Outside the `Show`: an update drops the check while its dialog is still open. */}
      <PluginUpdateDialog
        plugin={props.plugin}
        tag={updateTag()}
        onClose={() => setUpdateTag(null)}
      />
    </div>
  );
};
