import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Show, omit } from 'solid-js';

import { Checkbox, type CheckboxRootProps } from '@/shared/ui-kit';

export const OverrideCheckbox = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, CheckboxRootProps<T>>,
) => {
  const others = omit(props, 'label');

  return (
    <Checkbox
      label={
        <Show when={typeof props.label === 'string'} fallback={props.label}>
          <span class='text-muted-foreground'>{props.label}</span>
        </Show>
      }
      {...(others as PolymorphicProps<T, CheckboxRootProps<T>>)}
    />
  );
};
