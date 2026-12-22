import type { Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';

import { LOCALE_OPTIONS } from '../model/localeOptions';

export type ChangeLanguageEntryProps = SettingsEntryProps;

export const ChangeLanguageEntry: Component<ChangeLanguageEntryProps> = (
  props,
) => {
  const [{ locale, t }, { setLocale }] = useTranslation();

  return (
    <SettingsEntry
      title={t('settings.language')}
      description={t('settings.languageDescription')}
      {...props}
    >
      <SettingsSelect
        class='w-32'
        options={LOCALE_OPTIONS}
        value={locale()}
        onChange={setLocale}
      />
    </SettingsEntry>
  );
};
