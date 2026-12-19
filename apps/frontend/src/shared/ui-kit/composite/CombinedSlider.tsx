import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Show, splitProps } from 'solid-js';

import type { SliderRootProps } from '../primitives/Slider';

import {
  Slider,
  SliderFill,
  SliderThumb,
  SliderTrack,
  SliderValueLabel,
} from '../primitives/Slider';

export type CombinedSliderProps<T extends ValidComponent = 'div'> =
  SliderRootProps<T> & {
    withLabel?: boolean;
    /** Attributes of the focusable thumb, e.g. its accessible name. */
    thumbProps?: { 'aria-labelledby'?: string; 'aria-label'?: string };
  };

export const CombinedSlider = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, CombinedSliderProps<T>>,
) => {
  const [local, others] = splitProps(props, ['withLabel', 'thumbProps']);

  return (
    <Slider {...(others as PolymorphicProps<T, SliderRootProps<T>>)}>
      <Show when={local.withLabel}>
        <SliderValueLabel />
      </Show>
      <SliderTrack>
        <SliderFill />
        <SliderThumb {...local.thumbProps} />
      </SliderTrack>
    </Slider>
  );
};
