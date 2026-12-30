import { type Component } from 'solid-js';

import type { CollapsibleSettingsEntryProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { CollapsibleSettingsEntry } from '@/shared/settings-layout';

import { SelectTheme } from './SelectTheme';
import { SelectThemeForColorModeEntry } from './SelectThemeForColorModeEntry';

export type ThemeEntryProps = CollapsibleSettingsEntryProps;

export const ThemeEntry: Component<ThemeEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <CollapsibleSettingsEntry
      title={t('settings.colorScheme')}
      description={t('settings.colorSchemeDescription')}
      collapsibleContent={<SelectThemeForColorModeEntry />}
      {...props}
    >
      <SelectTheme
        onClick={(e) => e.stopPropagation()}
        onKeyPress={(e) => e.stopPropagation()}
      />
    </CollapsibleSettingsEntry>
  );
};
