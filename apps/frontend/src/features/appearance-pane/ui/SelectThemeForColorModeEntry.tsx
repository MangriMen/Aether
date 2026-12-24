import type { Component } from 'solid-js';

import { createMemo, omit } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import { useThemeContext } from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry } from '@/shared/settings-layout';
import { cn } from '@/shared/utils';

import { SelectThemeForColorMode } from './SelectThemeForColorMode';

export type SelectThemeForColorModeEntryProps = SettingsEntryProps;

export const SelectThemeForColorModeEntry: Component<
  SelectThemeForColorModeEntryProps
> = (props) => {
  const others = omit(props, 'class');
  const [{ t }] = useTranslation();
  const [themeContext] = useThemeContext();

  const isSystemColorMode = createMemo(
    () => themeContext.rawTheme === 'system',
  );

  return (
    <SettingsEntry
      class={cn(props.class, {
        'text-muted-foreground': !isSystemColorMode(),
      })}
      title={t('settings.systemColorMode')}
      description={t('settings.systemColorModeDescription')}
      {...others}
    >
      <SelectThemeForColorMode />
    </SettingsEntry>
  );
};
