import { createMemo, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';
import type { Option } from '@/shared/ui-kit';

import { useSetPlatformProvider } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';

import type { PlatformProvider } from '../model/groupProvidersByPlatform';

export type PlatformProviderEntryProps = SettingsEntryProps & {
  platform: string;
  providers: PlatformProvider[];
  /** The provider id stored in the settings, if the user chose one. */
  selected?: string;
  /** Replaces saving the choice. */
  onChoose?: (platform: string, providerId: string | null) => void;
};

// Select values cannot be null or empty, and a provider id always has a `#`.
const AUTOMATIC = 'automatic';

export const PlatformProviderEntry: Component<PlatformProviderEntryProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const setPlatformProvider = useSetPlatformProvider();

  const options = createMemo<Option<string>[]>(() => {
    const available = props.providers.map((provider) => ({
      name: provider.name,
      value: provider.id,
    }));

    // A stored choice whose plugin is gone is shown, not dropped: resolving
    // stays an error until the user picks another provider.
    const selected = props.selected;
    const isUnavailable =
      selected && !available.some((o) => o.value === selected);

    return [
      {
        name: t('settings.contentProviders.automatic') ?? '',
        value: AUTOMATIC,
      },
      ...available,
      ...(isUnavailable
        ? [
            {
              name:
                t('settings.contentProviders.unavailable', { id: selected }) ??
                '',
              value: selected,
            },
          ]
        : []),
    ];
  });

  const handleChange = (value: string) => {
    const providerId = value === AUTOMATIC ? null : value;

    if (props.onChoose) {
      props.onChoose(props.platform, providerId);
      return;
    }

    void setPlatformProvider.mutate({ platform: props.platform, providerId });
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
        value={props.selected ?? AUTOMATIC}
        onChange={handleChange}
        disabled={setPlatformProvider.isPending}
      />
    </SettingsEntry>
  );
};
