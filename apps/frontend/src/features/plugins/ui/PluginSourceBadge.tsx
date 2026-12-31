import type { ComponentProps } from '@solidjs/web';

import IconMdiFolderOutline from '~icons/mdi/folder-outline';
import IconMdiGithub from '~icons/mdi/github';
import IconMdiHelpCircleOutline from '~icons/mdi/help-circle-outline';
import { Match, Switch, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import { getOriginDescription, getOriginLabel } from '../model/pluginOrigin';

export type PluginSourceBadgeProps = {
  origin: Plugin['origin'];
};

/**
 * Where a plugin came from: a release the launcher installed itself, one it cannot confirm, or
 * this computer. Information, not a warning.
 */
export const PluginSourceBadge: Component<
  ComponentProps<'span'> & PluginSourceBadgeProps
> = (props) => {
  const others = omit(props, 'class', 'origin');

  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={getOriginDescription(props.origin, t)}
      as='span'
      role='img'
      tabindex={0}
      class={cn('flex text-muted-foreground', props.class)}
      aria-label={getOriginLabel(props.origin, t)}
      {...others}
    >
      <Switch fallback={<IconMdiFolderOutline />}>
        <Match when={props.origin.type === 'release'}>
          <IconMdiGithub />
        </Match>
        <Match when={props.origin.type === 'unconfirmed'}>
          <IconMdiHelpCircleOutline />
        </Match>
      </Switch>
    </CombinedTooltip>
  );
};
