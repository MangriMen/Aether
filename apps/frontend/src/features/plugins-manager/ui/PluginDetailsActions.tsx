import type { ComponentProps } from '@solidjs/web';

import IconMdiDelete from '~icons/mdi/delete';
import { createMemo, Show, splitProps, type Component } from 'solid-js';

import {
  PluginUpdateButton,
  TogglePluginButton,
  useDisablePlugin,
  useEnablePlugin,
  useIsUpdatingPlugin,
  useRemovePlugin,
  useUpdatesData,
  type Plugin,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { Button, Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { PluginVersionDropdown } from './PluginVersionDropdown';

export type PluginDetailsActionsProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginDetailsActions: Component<PluginDetailsActionsProps> = (
  props,
) => {
  const [local, others] = splitProps(props, ['plugin', 'class']);
  const [{ t }] = useTranslation();

  const pluginId = () => local.plugin.manifest.metadata.id;

  const removePlugin = useRemovePlugin();
  const isUpdating = useIsUpdatingPlugin(pluginId);
  const disablePlugin = useDisablePlugin();
  const enablePlugin = useEnablePlugin();

  // Block ALL actions while any mutation is in-flight
  const isMutating = createMemo(
    () =>
      isUpdating() ||
      removePlugin.isPending ||
      disablePlugin.isPending ||
      enablePlugin.isPending,
  );

  const handleRemove = () => {
    removePlugin.mutate(local.plugin.manifest.metadata.id);
  };

  const updates = useUpdatesData(pluginId);
  const hasChecked = createMemo(() => updates() != null);

  return (
    <div class={cn('gap-2 flex items-center', local.class)} {...others}>
      <PluginUpdateButton plugin={local.plugin} />
      <TogglePluginButton plugin={local.plugin} disabled={isMutating()} />

      <div class='rounded-md flex overflow-hidden border'>
        <Button
          variant='destructive'
          size='sm'
          class={cn('rounded-none', { 'border-0': hasChecked() })}
          leadingIcon={IconMdiDelete}
          onClick={handleRemove}
          disabled={isMutating()}
        >
          {t('common.remove')}
        </Button>
        <Show when={hasChecked()}>
          <Separator orientation='vertical' />
        </Show>
        <PluginVersionDropdown plugin={local.plugin} disabled={isMutating()} />
      </div>
    </div>
  );
};
