import type { ComponentProps } from '@solidjs/web';

import { createMemo, For, Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type {
  ContentProviderCapability,
  ImporterCapability,
  PluginCapabilities,
  UpdaterCapability,
} from '../model/pluginCapabilities';

import { PluginCapabilityCard } from './PluginCapabilityCard';

export type PluginCapabilitiesSectionProps = ComponentProps<'div'> & {
  capabilities: PluginCapabilities | null;
};

export const PluginCapabilitiesSection: Component<
  PluginCapabilitiesSectionProps
> = (props) => {
  const others = omit(props, 'capabilities', 'class');
  const [{ t }] = useTranslation();

  const caps = createMemo(() => props.capabilities);

  const hasImporters = createMemo(
    () => !isNil(caps()?.importers) && caps()!.importers!.length > 0,
  );
  const hasUpdaters = createMemo(
    () => !isNil(caps()?.updaters) && caps()!.updaters!.length > 0,
  );
  const hasContentProviders = createMemo(
    () =>
      !isNil(caps()?.contentProviders) && caps()!.contentProviders!.length > 0,
  );

  return (
    <Show when={hasImporters() || hasUpdaters() || hasContentProviders()}>
      <div class={cn('gap-4 flex flex-col', props.class)} {...others}>
        <Show when={hasImporters()}>
          <div class='gap-2 flex flex-col'>
            <FieldLabel>{t('plugin.importers')}</FieldLabel>
            <For each={caps()!.importers as ImporterCapability[]}>
              {(importer) => <PluginCapabilityCard capability={importer} />}
            </For>
          </div>
        </Show>
        <Show when={hasUpdaters()}>
          <div class='gap-2 flex flex-col'>
            <FieldLabel>{t('plugin.updaters')}</FieldLabel>
            <For each={caps()!.updaters as UpdaterCapability[]}>
              {(updater) => <PluginCapabilityCard capability={updater} />}
            </For>
          </div>
        </Show>
        <Show when={hasContentProviders()}>
          <div class='gap-2 flex flex-col'>
            <FieldLabel>{t('plugin.contentProviders')}</FieldLabel>
            <For each={caps()!.contentProviders as ContentProviderCapability[]}>
              {(provider) => <PluginCapabilityCard capability={provider} />}
            </For>
          </div>
        </Show>
      </div>
    </Show>
  );
};
