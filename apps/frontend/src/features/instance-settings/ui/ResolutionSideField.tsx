import type { FormStore } from '@formisch/solid/v2';

import { Field } from '@formisch/solid/v2';
import { type Component } from 'solid-js';

import type { WindowSettingsSchema } from '../model/windowSettingsSchema';

import { ResolutionInput } from './ResolutionInput';

export type ResolutionSideFieldProps = {
  form: FormStore<typeof WindowSettingsSchema>;
  side: 'width' | 'height';
  label: string | undefined;
  disabled?: boolean;
  /** What the field shows for the typed value, which may be inherited or not set yet. */
  getDisplayValue: (value: string | undefined) => string;
  onBlur: () => void;
};

export const ResolutionSideField: Component<ResolutionSideFieldProps> = (
  props,
) => (
  <Field of={props.form} path={['resolution', props.side]}>
    {(field) => (
      <ResolutionInput
        value={props.getDisplayValue(field.input as string | undefined)}
        disabled={props.disabled}
        inputProps={{
          'aria-label': props.label,
          ...field.props,
          onBlur: () => {
            field.props.onBlur?.();
            props.onBlur();
          },
        }}
      />
    )}
  </Field>
);
