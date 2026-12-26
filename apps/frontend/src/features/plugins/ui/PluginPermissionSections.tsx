import { Show, type Component } from 'solid-js';

import type { ProviderPluginPreviewDto } from '@/platform/bindings/plugin';

import { PluginAllowedHostsSection } from './PluginAllowedHostsSection';
import { PluginCapabilitiesSection } from './PluginCapabilitiesSection';
import { PluginHostFunctionsSection } from './PluginHostFunctionsSection';

export type PluginPermissionSectionsProps = Pick<
  ProviderPluginPreviewDto,
  'manifest' | 'capabilities'
>;

/** Everything a build asks for, as shown before it is installed. */
export const PluginPermissionSections: Component<
  PluginPermissionSectionsProps
> = (props) => (
  <>
    <Show when={props.capabilities}>
      {(c) => <PluginCapabilitiesSection capabilities={c()} />}
    </Show>
    <PluginAllowedHostsSection
      allowedHosts={props.manifest.allowedHosts}
      wideHosts={props.manifest.wideAllowedHosts}
    />
    <PluginHostFunctionsSection
      hostFunctions={props.manifest.hostFunctions}
      risks={props.manifest.hostFunctionRisks}
    />
  </>
);
