import { useColorMode } from '@kobalte/core/color-mode';
import { createMemo } from 'solid-js';

import type { Option } from '@/shared/ui-kit';

import { isSystemTheme, useThemeContext } from '@/features/appearance';
import { useEditAppSettings, type WindowEffect } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsSelect } from '@/shared/settings-layout';
import { Skeleton } from '@/shared/ui-kit';

import { AppSettingsBoundary } from './AppSettingsBoundary';

type GeneralizedWindowEffect = 'off' | 'mica' | 'acrylic';

const WINDOW_EFFECTS: GeneralizedWindowEffect[] = ['off', 'mica', 'acrylic'];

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

  const updateSettings = useEditAppSettings();

  const options = createMemo<Option<GeneralizedWindowEffect>[]>(() =>
    WINDOW_EFFECTS.map((value) => ({
      value,
      name: t(`settings.windowEffectVariant.${value}`) ?? value,
    })),
  );

  const handleSetWindowEffect = (effect: GeneralizedWindowEffect) => {
    let newValue: WindowEffect = effect;

    if (effect === 'mica') {
      newValue = isSystemTheme(theme.rawTheme) ? 'mica' : `mica_${colorMode()}`;
    }

    void updateSettings.mutate({
      windowEffect: newValue,
    });
  };

  return (
    <AppSettingsBoundary fallback={<Skeleton class='h-9 w-32 rounded-md' />}>
      {(settings) => (
        <SettingsSelect
          triggerClass='gap-1.5 whitespace-nowrap'
          value={WINDOW_EFFECT_MAP[settings().windowEffect] ?? 'off'}
          options={options()}
          onChange={handleSetWindowEffect}
        />
      )}
    </AppSettingsBoundary>
  );
};
