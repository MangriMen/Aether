import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import {
  PluginCapabilitiesSection,
  PluginHostFunctionsSection,
} from '@/features/plugins';
import { cn } from '@/shared/utils';

import type { PluginDetailsTabProps } from '../model/pluginDetailsTabs';

export type PluginCapabilitiesTabProps = ComponentProps<'div'> &
  PluginDetailsTabProps;

export const PluginCapabilitiesTab: Component<PluginCapabilitiesTabProps> = (
  props,
) => {
  const others = omit(props, 'plugin', 'class');

  return (
    <div
      class={cn('gap-4 flex flex-col overflow-y-auto', props.class)}
      {...others}
    >
      <PluginCapabilitiesSection
        capabilities={props.plugin.capabilities ?? null}
      />
      <PluginHostFunctionsSection
        hostFunctions={props.plugin.manifest.api.hostFunctions}
        risks={props.plugin.hostFunctionRisks}
      />
    </div>
  );
};
