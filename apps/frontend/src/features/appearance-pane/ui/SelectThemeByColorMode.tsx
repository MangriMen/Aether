import type { ColorMode } from '@kobalte/core/color-mode';
import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import type { Theme } from '@/features/appearance';
import type { Option } from '@/shared/ui-kit';

import {
  getThemeLabel,
  THEME_BY_MODE,
  useThemeContext,
} from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { SettingsSelect } from '@/shared/settings-layout';

type SelectThemeByColorModeProps = {
  colorMode: ColorMode;
  disabled?: boolean;
  'aria-labelledby': string;
};

const SelectThemeByColorMode: Component<SelectThemeByColorModeProps> = (
  props,
) => {
  const [themeContext, { setThemeByColorMode }] = useThemeContext();

  const [{ t }] = useTranslation();

  const options = createMemo<Option<Theme>[]>(() =>
    (THEME_BY_MODE[props.colorMode] ?? []).map((theme) => ({
      name: getThemeLabel(theme, t),
      value: theme.value,
    })),
  );

  return (
    <SettingsSelect
      class='w-32'
      aria-labelledby={props['aria-labelledby']}
      disabled={props.disabled}
      options={options()}
      value={themeContext[`${props.colorMode}Theme`]}
      onChange={(theme) => setThemeByColorMode(props.colorMode, theme)}
    />
  );
};

export default SelectThemeByColorMode;
