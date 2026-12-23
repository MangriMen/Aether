import { Match, Switch, type Component, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import { usePluginStates } from '../lib/usePluginStates';
import { useTogglePlugin } from '../lib/useTogglePlugin';
import { type Plugin } from '../model/plugin';

export type TogglePluginButtonProps = KobalteDomProps<'div'> & {
  plugin: Plugin;
};

export const TogglePluginButton: Component<TogglePluginButtonProps> = (
  props,
) => {
  const others = omit(props, 'plugin', 'class');

  const [{ t }] = useTranslation();

  const { isDisabled, isLoading, isEnabled } = usePluginStates(
    () => props.plugin.state,
  );
  const { toggle, isBusy } = useTogglePlugin(() => props.plugin);

  return (
    <Button
      size='sm'
      disabled={isBusy()}
      loading={isLoading()}
      onClick={toggle}
      {...others}
    >
      <Switch>
        <Match when={isDisabled() || isLoading()}>{t('common.enable')}</Match>
        <Match when={isEnabled()}>{t('common.disable')}</Match>
      </Switch>
    </Button>
  );
};
