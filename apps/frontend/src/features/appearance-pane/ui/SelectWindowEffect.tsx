import { useColorMode } from '@kobalte/core/color-mode';
import { createMemo } from 'solid-js';

import { isSystemTheme, useThemeContext } from '@/features/appearance';
import { useEditAppSettings, type WindowEffect } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { useSettingsEntryLabel } from '@/shared/settings-layout';
import { CombinedSelect, Skeleton, type Option } from '@/shared/ui-kit';

import { AppSettingsBoundary } from './AppSettingsBoundary';

type GeneralizedWindowEffect = 'off' | 'mica' | 'acrylic';

const SELECT_WINDOW_EFFECT_OPTIONS: Option<
  GeneralizedWindowEffect,
  GeneralizedWindowEffect
>[] = [
  {
    name: 'off',
    value: 'off',
  },
  {
    name: 'mica',
    value: 'mica',
  },
  {
    name: 'acrylic',
    value: 'acrylic',
  },
] as const;

const WINDOW_EFFECT_MAP: Record<WindowEffect, GeneralizedWindowEffect> = {
  off: 'off',
  mica: 'mica',
  mica_light: 'mica',
  mica_dark: 'mica',
  acrylic: 'acrylic',
};

export const SelectWindowEffect = () => {
  const [{ t }] = useTranslation();
  const [theme] = useThemeContext();
  const { colorMode } = useColorMode();

  const labelProps = useSettingsEntryLabel();
  const updateSettings = useEditAppSettings();

  const translatedOptions = createMemo(() =>
    SELECT_WINDOW_EFFECT_OPTIONS.map((option) => ({
      ...option,
      name: t(`settings.windowEffectVariant.${option.name}`) ?? option.name,
    })),
  );

  // Called under the boundary only, once the settings are there.
  const currentOption = (effect: WindowEffect) =>
    translatedOptions().find(
      (opt) => opt.value === WINDOW_EFFECT_MAP[effect],
    ) ?? translatedOptions()[0];

  const handleSetWindowEffect = async (
    option: Option<GeneralizedWindowEffect> | null,
  ) => {
    if (!option) {
      return;
    }

    let newValue: WindowEffect = option.value;

    if (option.value === 'mica') {
      newValue = isSystemTheme(theme.rawTheme) ? 'mica' : `mica_${colorMode()}`;
    }

    updateSettings
      .mutate({
        windowEffect: newValue,
      })
      .catch(logError);
  };

  return (
    <AppSettingsBoundary fallback={<Skeleton class='h-9 w-32 rounded-md' />}>
      {(settings) => (
        <CombinedSelect
          optionValue='value'
          optionTextValue='name'
          value={currentOption(settings().windowEffect)}
          options={translatedOptions()}
          onChange={handleSetWindowEffect}
          triggerProps={labelProps}
        />
      )}
    </AppSettingsBoundary>
  );
};
