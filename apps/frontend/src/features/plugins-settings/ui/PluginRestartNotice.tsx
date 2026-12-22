import { Show, untrack, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useLastPluginReload, type Plugin } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { RestartPluginButton } from './RestartPluginButton';

export type PluginRestartNoticeProps = {
  plugin: Plugin;
  class?: string;
};

/**
 * Says what has not taken effect yet — folders, the only settings fixed when a plugin starts —
 * with the restart that applies them right there. A refused restart (the plugin is busy) is
 * shown here until the next attempt, and the notice stays.
 */
export const PluginRestartNotice: Component<PluginRestartNoticeProps> = (
  props,
) => (
  <Show when={props.plugin.restartNeeded}>
    <RestartNotice plugin={props.plugin} class={props.class} />
  </Show>
);

// Mounted each time the need arises, so what it sets aside at creation is what happened before.
const RestartNotice: Component<PluginRestartNoticeProps> = (props) => {
  const [{ t }] = useTranslation();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const lastReload = useLastPluginReload(pluginId);

  // A refusal from before the notice appeared is about an earlier need, not this one: the
  // attempt made so far is set aside and only a later one is shown.
  const dismissedId = untrack(lastReload)?.mutationId;

  const refusal = () => {
    const reload = lastReload();

    return reload?.status === 'error' && reload.mutationId !== dismissedId
      ? reload.error
      : undefined;
  };

  return (
    <div
      role='status'
      class={cn(
        'gap-2 rounded-md px-3 py-2 bg-secondary/secondary flex flex-col',
        props.class,
      )}
    >
      <div class='gap-4 flex items-center justify-between'>
        <span class='text-sm font-medium'>{t('plugin.restartNeeded')}</span>
        <RestartPluginButton pluginId={pluginId()} />
      </div>
      <Show when={refusal()}>
        {(error) => (
          <InlineError
            error={error()}
            fallback={t('plugin.restartFailed')}
            role='alert'
          />
        )}
      </Show>
    </div>
  );
};
