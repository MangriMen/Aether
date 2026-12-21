import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Show, omit } from 'solid-js';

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
  const others = omit(props, 'withLabel', 'thumbProps');

  return (
    <Slider {...(others as PolymorphicProps<T, SliderRootProps<T>>)}>
      <Show when={props.withLabel}>
        <SliderValueLabel />
      </Show>
      <SliderTrack>
        <SliderFill />
        <SliderThumb {...props.thumbProps} />
      </SliderTrack>
    </Slider>
  );
};
