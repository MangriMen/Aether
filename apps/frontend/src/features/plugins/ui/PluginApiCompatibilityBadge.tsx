import type { ComponentProps } from '@solidjs/web';

import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import { createMemo, Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useApiVersion } from '../api/pluginQueries';
import { checkIsApiCompatible } from '../model/checkIsApiCompatible';

export type PluginApiCompatibilityBadgeProps = {
  /** SemVer requirement from the plugin manifest, e.g. `"^2.3.0"` */
  apiVersion: string;
};

export const PluginApiCompatibilityBadge: Component<
  ComponentProps<'span'> & PluginApiCompatibilityBadgeProps
> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const launcherApiVersion = useApiVersion();

  const isApiCompatible = createMemo(() => {
    const launcherVersion = loadedData(launcherApiVersion);

    if (!launcherVersion) {
      return true;
    }

    return checkIsApiCompatible(launcherVersion, props.apiVersion);
  });

  return (
    <Show when={!isApiCompatible()}>
      <CombinedTooltip
        label={t('plugin.incompatibleApiVersion')}
        as='div'
        class={cn('text-warning flex', props.class)}
        {...others}
      >
        <IconMdiAlertOutline />
      </CombinedTooltip>
    </Show>
  );
};
