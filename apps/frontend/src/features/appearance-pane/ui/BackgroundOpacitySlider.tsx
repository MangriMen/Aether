import type { ComponentProps } from '@solidjs/web';

import { createMemo, splitProps, type Component } from 'solid-js';

import { useThemeContext } from '@/features/appearance';
import { useSettingsEntryLabel } from '@/shared/settings-layout';
import { CombinedSlider, CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type BackgroundOpacitySliderProps = ComponentProps<'div'>;

const MIN_PERCENT = 0;
const MAX_PERCENT = 100;
const SCALE_FACTOR = 100;

export const BackgroundOpacitySlider: Component<
  BackgroundOpacitySliderProps
> = (props) => {
  const [local, others] = splitProps(props, ['class']);

  const [theme, { setTransparency }] = useThemeContext();

  const currentTransparency = createMemo(() =>
    Math.round(theme.transparency * SCALE_FACTOR),
  );

  const updateTransparency = (percent: number) => {
    if (Number.isNaN(percent)) {
      return;
    }

    const clamped = Math.max(MIN_PERCENT, Math.min(MAX_PERCENT, percent));
    setTransparency(clamped / SCALE_FACTOR);
  };

  const handleSliderChange = (values: number[]) => {
    const firstValue = values[0];

    if (firstValue === undefined) {
      return;
    }

    updateTransparency(firstValue);
  };

  const handleTextChange = (value: string) => {
    updateTransparency(parseFloat(value));
  };

  return (
    <div
      class={cn(
        'gap-4 rounded-md bg-background p-1.5 flex items-center',
        local.class,
      )}
      {...others}
    >
      <CombinedSlider
        class='w-60 rounded-md pl-1'
        minValue={MIN_PERCENT}
        maxValue={SCALE_FACTOR}
        value={[currentTransparency()]}
        onChange={handleSliderChange}
        thumbProps={useSettingsEntryLabel()}
      />
      <CombinedTextField
        class='w-[8ch]'
        value={currentTransparency().toString()}
        onChange={handleTextChange}
        inputProps={{
          type: 'number',
          min: MIN_PERCENT,
          max: MAX_PERCENT,
          ...useSettingsEntryLabel(),
        }}
      />
    </div>
  );
};
