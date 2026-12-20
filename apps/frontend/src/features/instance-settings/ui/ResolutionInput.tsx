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
      class={cn('w-[6ch]', props.class)}
      inputProps={{
        type: 'text',
        inputMode: 'numeric',
        class:
          'border-none bg-transparent focus:bg-transparent grow focus-visible:ring-none focus-visible:ring-0 focus-visible:shadow-none text-center px-0',
        maxLength: 5,
        ...props.inputProps,
      }}
      {...others}
    />
  );
};
