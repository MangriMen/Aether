import { createMemo, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';
import type { Option } from '@/shared/ui-kit';

import {
  INSTALL_STYLES,
  useThemeContext,
  type StoredInstallStyle,
} from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';

export type InstallStyleEntryProps = SettingsEntryProps;

export const InstallStyleEntry: Component<InstallStyleEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  const [themeContext, { setInstallStyle }] = useThemeContext();

  const options = createMemo<Option<StoredInstallStyle>[]>(() => [
    { value: INSTALL_STYLES.Fall, name: t('settings.installStyleFall') ?? '' },
    { value: INSTALL_STYLES.Set, name: t('settings.installStyleSet') ?? '' },
  ]);

  return (
    <SettingsEntry
      title={t('settings.installStyle')}
      description={t('settings.installStyleDescription')}
      {...props}
    >
      <SettingsSelect
        class='w-52 min-w-52'
        options={options()}
        value={themeContext.installStyle}
        onChange={setInstallStyle}
      />
    </SettingsEntry>
  );
};
