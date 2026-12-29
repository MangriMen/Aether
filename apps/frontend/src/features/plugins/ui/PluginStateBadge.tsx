import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import {
  getTranslatedStateLabel,
  getTranslatedStateReason,
} from '../model/pluginState';

export type PluginStateBadgeProps = ComponentProps<'span'> & {
  plugin: Pick<Plugin, 'state' | 'stateReason'>;
};

/**
 * Short label for a plugin the core refused to run: `Incompatible` or
 * `Failed`. The tooltip says why.
 */
export const PluginStateBadge: Component<PluginStateBadgeProps> = (props) => {
  const others = omit(props, 'plugin', 'class');

  const [{ t }] = useTranslation();

  const label = () => getTranslatedStateLabel(props.plugin.state, t);

  return (
    <Show when={label()}>
      <CombinedTooltip
        label={getTranslatedStateReason(props.plugin.stateReason, t)}
        as='span'
        tabindex={0}
        class={cn(
          'text-xs font-medium text-destructive-soft-foreground',
          props.class,
        )}
        {...others}
      >
        {label()}
      </CombinedTooltip>
    </Show>
  );
};
