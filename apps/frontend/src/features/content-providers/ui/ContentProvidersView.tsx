import { For, Show, type Component } from 'solid-js';

import type { ProviderIdDto } from '@/platform/bindings/settings';

import { useTranslation } from '@/shared/i18n';
import { SettingsGroup } from '@/shared/settings-layout';

import type { PlatformProviders } from '../model/groupProvidersByPlatform';

import { PlatformProviderEntry } from './PlatformProviderEntry';

export interface ContentProvidersViewProps {
  /** The platforms to choose a provider for. */
  groups: PlatformProviders[];
  /** The stored choice of provider per platform. */
  selected?: Partial<Record<string, ProviderIdDto | null>>;
  /** Replaces saving the choice, for showing the view without settings. */
  onChoose?: (platform: string, providerId: ProviderIdDto | null) => void;
}

export const ContentProvidersView: Component<ContentProvidersViewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <Show
      when={props.groups.length > 0}
      fallback={
        <p class='text-muted-foreground'>
          {t('settings.contentProviders.nothingToChoose')}
        </p>
      }
    >
      <SettingsGroup>
        <For each={props.groups}>
          {(group) => (
            <PlatformProviderEntry
              platform={group.platform}
              providers={group.providers}
              selected={props.selected?.[group.platform]}
              onChoose={props.onChoose}
            />
          )}
        </For>
      </SettingsGroup>
    </Show>
  );
};
