import { type Component, omit } from 'solid-js';

import {
  CombinedTextField,
  type CombinedTextFieldProps,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type ResolutionInputProps = CombinedTextFieldProps;

export const ResolutionInput: Component<ResolutionInputProps> = (props) => {
  const others = omit(props, 'inputProps', 'class');

  return (
    <CombinedTextField
      // Five digits and the field's padding.
      class={cn('w-[9ch]', props.class)}
      inputProps={{
        type: 'text',
        inputmode: 'numeric',
        class: 'text-center',
        maxlength: 5,
        ...props.inputProps,
      }}
      {...others}
    />
  );
};
