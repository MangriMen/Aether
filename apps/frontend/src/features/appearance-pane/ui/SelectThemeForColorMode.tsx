import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createUniqueId, omit } from 'solid-js';

import { useThemeContext } from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import SelectThemeByColorMode from './SelectThemeByColorMode';

type SelectThemeForColorModeProps = ComponentProps<'div'>;

const SelectThemeForColorMode: Component<SelectThemeForColorModeProps> = (
  props,
) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const [themeContext] = useThemeContext();

  const lightLabelId = createUniqueId();
  const darkLabelId = createUniqueId();

  const isSystemColorMode = createMemo(
    () => themeContext.rawTheme === 'system',
  );

  return (
    <div
      class={cn(
        'gap-x-4 gap-y-2 grid grid-cols-[max-content_auto] items-center',
        props.class,
      )}
      {...others}
    >
      <FieldLabel id={lightLabelId} class='text-sm'>
        {t('settings.light')}
      </FieldLabel>
      <SelectThemeByColorMode
        colorMode='light'
        aria-labelledby={lightLabelId}
        disabled={!isSystemColorMode()}
      />

      <FieldLabel id={darkLabelId} class='text-sm'>
        {t('settings.dark')}
      </FieldLabel>
      <SelectThemeByColorMode
        colorMode='dark'
        aria-labelledby={darkLabelId}
        disabled={!isSystemColorMode()}
      />
    </div>
  );
};

export default SelectThemeForColorMode;
