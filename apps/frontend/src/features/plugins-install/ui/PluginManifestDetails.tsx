import type { JSX } from '@solidjs/web';

import { Show, type Component } from 'solid-js';

import {
  PluginInfoHeader,
  PluginPermissionSections,
  TechnicalText,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { Image, Separator } from '@/shared/ui-kit';

import type { ProviderPluginPreview } from '../model/pluginProvider';

export type PluginManifestDetailsProps = {
  manifest: ProviderPluginPreview['manifest'];
  capabilities: ProviderPluginPreview['capabilities'];
  /** Shown while the plugin has no name of its own. */
  fallbackName: string;
  /** What installing it does to the launcher, read before what it asks for. */
  children?: JSX.Element;
};

/**
 * What a plugin is and asks for, as shown before any install of it: who it is, what it asks,
 * and only then what it says about itself.
 */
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
      <div class='gap-3 flex shrink-0 items-start'>
        <Image class='size-12 shrink-0' />
        <div class='min-w-0 flex flex-1 flex-col'>
          <PluginInfoHeader
            name={props.manifest.name || props.fallbackName}
            version={props.manifest.version}
            apiVersion={props.manifest.apiVersion ?? null}
            authors={authors()}
          />
          {/* The name is whatever the plugin says; the id is what gets replaced. */}
          <span class='text-xs max-h-16 overflow-y-auto text-muted-foreground'>
            id: <TechnicalText value={props.manifest.id} />
          </span>
        </div>
      </div>

      {props.children}

      <Separator class='shrink-0' />

      <PluginPermissionSections
        manifest={props.manifest}
        capabilities={props.capabilities}
      />

      <Show when={props.manifest.description}>
        {(description) => (
          <div class='gap-1 flex shrink-0 flex-col'>
            <span class='text-xs text-muted-foreground'>
              {t('plugins.authorDescription')}
            </span>
            <p class='rounded-md px-3 py-2 text-sm wrap-anywhere overflow-hidden border'>
              {description()}
            </p>
          </div>
        )}
      </Show>

      <Show when={props.manifest.license}>
        {(license) => (
          <span class='text-sm wrap-anywhere text-muted-foreground'>
            {t('plugins.pluginLicense')}: <bdi>{license()}</bdi>
          </span>
        )}
      </Show>
    </>
  );
};
