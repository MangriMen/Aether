import { Match, Switch, type Component, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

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
      // Not `disabled` or `loading`, which drop the focus: the question the enabling may ask
      // has to give it back here. `toggle` does nothing while busy or loading.
      aria-disabled={isBusy() || isLoading() ? 'true' : undefined}
      class={cn('aria-disabled:pointer-events-none aria-disabled:opacity-50', {
        'animate-pulse-border delay-200': isLoading(),
      })}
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
