import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import type { ThemeConfig } from '@/features/appearance';
import type { Option } from '@/shared/ui-kit';

import { getThemeLabel, THEMES, useThemeContext } from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { SettingsSelect } from '@/shared/settings-layout';

export type SelectThemeProps = Pick<ComponentProps<'div'>, 'onClick'> &
  Pick<ComponentProps<'div'>, 'onKeyPress'>;

export const SelectTheme: Component<SelectThemeProps> = (props) => {
  const [{ t }] = useTranslation();
  const [themeContext, { setTheme }] = useThemeContext();

  const themeOptions = createMemo<Option<ThemeConfig>[]>(() => [
    ...THEMES.map((theme) => ({
      name: getThemeLabel(theme, t),
      value: theme.value,
    })),
    { name: t('settings.themes.system') ?? 'system', value: 'system' },
  ]);

  return (
    <SettingsSelect<ThemeConfig>
      class='w-32'
      options={themeOptions()}
      value={themeContext.rawTheme}
      onChange={setTheme}
      separatorBefore='system'
      {...props}
    />
  );
};
