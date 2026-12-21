import { useColorMode } from '@kobalte/core/color-mode';
import { createMemo } from 'solid-js';

import { isSystemTheme, useThemeContext } from '@/features/appearance';
import {
  useAppSettings,
  useEditAppSettings,
  type WindowEffect,
} from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { loadedData } from '@/shared/query';
import { useSettingsEntryLabel } from '@/shared/settings-layout';
import { CombinedSelect, type Option } from '@/shared/ui-kit';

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

  const appSettings = useAppSettings();
  const updateSettings = useEditAppSettings();

  const translatedOptions = createMemo(() =>
    SELECT_WINDOW_EFFECT_OPTIONS.map((option) => ({
      ...option,
      name: t(`settings.windowEffectVariant.${option.name}`) ?? option.name,
    })),
  );

  const currentOption = createMemo(() => {
    const effect = loadedData(appSettings)?.windowEffect;
    const generalizedValue = effect ? WINDOW_EFFECT_MAP[effect] : 'off';

    return (
      translatedOptions().find((opt) => opt.value === generalizedValue) ??
      translatedOptions()[0]
    );
  });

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
    <CombinedSelect
      optionValue='value'
      optionTextValue='name'
      value={currentOption()}
      options={translatedOptions()}
      onChange={handleSetWindowEffect}
      triggerProps={useSettingsEntryLabel()}
    />
  );
};
