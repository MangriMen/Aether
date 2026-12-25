import { createMemo, type Component } from 'solid-js';

import type { ProviderIdDto } from '@/platform/bindings/settings';
import type { SettingsEntryProps } from '@/shared/settings-layout';
import type { Option } from '@/shared/ui-kit';

import { useEditSettings } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';

import type { PlatformProvider } from '../model/groupProvidersByPlatform';

import { providerKey } from '../model/providerKey';

export type PlatformProviderEntryProps = SettingsEntryProps & {
  platform: string;
  providers: PlatformProvider[];
  /**
   * The provider stored in the settings, if the user chose one; `null` is a
   * stored choice that could not be read.
   */
  selected?: ProviderIdDto | null;
  /** Replaces saving the choice. */
  onChoose?: (platform: string, providerId: ProviderIdDto | null) => void;
};

// Select values cannot be null or empty, and a provider key always has a `#`.
const AUTOMATIC = 'automatic';
const UNREADABLE = 'unreadable';

export const PlatformProviderEntry: Component<PlatformProviderEntryProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const editSettings = useEditSettings();

  const selectedValue = () => {
    if (props.selected === undefined) {
      return AUTOMATIC;
    }

    return props.selected === null ? UNREADABLE : providerKey(props.selected);
  };

  const options = createMemo<Option<string>[]>(() => {
    const available = props.providers.map((provider) => ({
      name: provider.name,
      value: providerKey(provider.providerId),
    }));
    const options = [
      {
        name: t('settings.contentProviders.automatic') ?? '',
        value: AUTOMATIC,
      },
      ...available,
    ];

    // A stored choice whose plugin is gone, or that cannot be read, is shown,
    // not dropped: resolving stays an error until the user picks another one.
    const value = selectedValue();

    if (!options.some((option) => option.value === value)) {
      options.push({
        name:
          (value === UNREADABLE
            ? t('settings.contentProviders.unknownUnavailable')
            : t('settings.contentProviders.unavailable', { id: value })) ?? '',
        value,
      });
    }

    return options;
  });

  const handleChange = (value: string) => {
    const providerId =
      props.providers.find(
        (provider) => providerKey(provider.providerId) === value,
      )?.providerId ?? null;

    // Only "Automatic" drops the choice.
    if (providerId === null && value !== AUTOMATIC) {
      return;
    }

    if (props.onChoose) {
      props.onChoose(props.platform, providerId);
      return;
    }

    void editSettings.mutate({
      platformProvider: { platform: props.platform, providerId },
    });
  };

  return (
    <SettingsEntry
      title={props.platform}
      description={t('settings.contentProviders.entryDescription', {
        platform: props.platform,
      })}
      variant={props.variant}
    >
      <SettingsSelect
        class='w-64'
        options={options()}
        value={selectedValue()}
        onChange={handleChange}
        disabled={editSettings.isPending}
      />
    </SettingsEntry>
  );
};
