import type { ColorMode, ConfigColorMode } from '@kobalte/core/color-mode';
import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import type { ThemeConfig } from '@/features/appearance';
import type { Option } from '@/shared/ui-kit';

import {
  getThemeLabel,
  THEME_BY_MODE,
  useThemeContext,
} from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui-kit';

type SelectThemeByColorModeProps<T extends ValidComponent = 'div'> =
  PolymorphicProps<T, { id?: string; disabled?: boolean; onChange?: never }> & {
    colorMode: ColorMode;
  };

const SelectThemeByColorMode: Component<SelectThemeByColorModeProps> = (
  props,
) => {
  const [themeContext, { setThemeByColorMode: setThemeForColorMode }] =
    useThemeContext();

  const [{ t }] = useTranslation();

  const options = createMemo<Option<ThemeConfig>[]>(() =>
    (THEME_BY_MODE[props.colorMode] ?? []).map((theme) => ({
      name: getThemeLabel(theme, t),
      value: theme.value,
    })),
  );

  const currentOption = createMemo(() =>
    options().find(
      (option) => option.value === themeContext[`${props.colorMode}Theme`],
    ),
  );

  const handleChangeTheme = (theme: Option<ThemeConfig> | null) => {
    if (!theme) {
      return;
    }

    setThemeForColorMode(props.colorMode, theme.value);
  };

  return (
    <Select
      class='w-32'
      multiple={false}
      options={options()}
      optionValue='name'
      optionTextValue='name'
      defaultValue={currentOption()}
      value={currentOption()}
      onChange={handleChangeTheme}
      itemComponent={(props) => (
        <SelectItem item={props.item}>{props.item.rawValue.name}</SelectItem>
      )}
      {...props}
    >
      <SelectTrigger>
        <SelectValue<Option<ConfigColorMode>>>
          {(state) => state.selectedOption().name}
        </SelectValue>
      </SelectTrigger>
      <SelectContent />
    </Select>
  );
};

export default SelectThemeByColorMode;
