import type { ComponentProps } from '@solidjs/web';

import { Match, Switch, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import { useDisablePlugin } from '../api/pluginQueries';
import { useForceEnablePluginWithDialog } from '../lib/useForceEnablePluginWithDialog';
import { usePluginStates } from '../lib/usePluginStates';
import { type Plugin } from '../model/plugin';

export type TogglePluginButtonProps = ComponentProps<'div'> & {
  plugin: Plugin;
  disabled?: boolean;
};

export const TogglePluginButton: Component<TogglePluginButtonProps> = (
  props,
) => {
  const others = omit(props, 'plugin', 'class', 'disabled');

  const [{ t }] = useTranslation();

  const { isDisabled, isLoading, isEnabled } = usePluginStates(
    () => props.plugin.state,
  );

  const { tryEnable } = useForceEnablePluginWithDialog();
  const { mutateAsync: disablePlugin } = useDisablePlugin();

  const togglePluginEnabled = async () => {
    if (isLoading()) {
      return;
    }

    try {
      const id = props.plugin.manifest.metadata.id;

      if (isEnabled()) {
        await disablePlugin(id);
      } else {
        await tryEnable(props.plugin);
      }
    } catch {
      /* empty */
    }
  };

  return (
    <Button
      size='sm'
      disabled={props.disabled}
      loading={isLoading()}
      onClick={togglePluginEnabled}
      {...others}
    >
      <Switch>
        <Match when={isDisabled() || isLoading()}>{t('common.enable')}</Match>
        <Match when={isEnabled()}>{t('common.disable')}</Match>
      </Switch>
    </Button>
  );
};
