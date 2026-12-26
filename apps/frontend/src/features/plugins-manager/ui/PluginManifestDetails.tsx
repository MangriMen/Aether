import { Show, type Component } from 'solid-js';

import {
  PluginAllowedHostsSection,
  PluginCapabilitiesSection,
  PluginHostFunctionsSection,
  PluginInfoHeader,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { Image, Separator } from '@/shared/ui-kit';

import type { ProviderPluginPreview } from '../model/pluginProvider';

export type PluginManifestDetailsProps = {
  manifest: ProviderPluginPreview['manifest'];
  capabilities: ProviderPluginPreview['capabilities'];
  /** Shown while the plugin has no name of its own. */
  fallbackName: string;
};

/** What a plugin is and asks for, as shown before any install of it. */
export const PluginManifestDetails: Component<PluginManifestDetailsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const authors = () =>
    props.manifest.authors.length > 0
      ? props.manifest.authors.join(', ')
      : undefined;

  return (
    <>
      <div class='gap-4 flex items-center'>
        <Image class='h-31 w-max' />
        <PluginInfoHeader
          class='flex-1'
          name={props.manifest.name || props.fallbackName}
          version={props.manifest.version}
          apiVersion={props.manifest.apiVersion ?? null}
          authors={authors()}
          description={props.manifest.description ?? null}
        />
      </div>

      <Separator />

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

      <Show when={props.manifest.license}>
        {(license) => (
          <span class='text-sm text-muted-foreground'>
            {t('plugins.pluginLicense')}: {license()}
          </span>
        )}
      </Show>
    </>
  );
};
