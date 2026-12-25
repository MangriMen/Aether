import type { FormStore } from '@formisch/solid/v2';

import { setInput, getInput, isDirty, Field } from '@formisch/solid/v2';
import { type Accessor, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type {
  JavaAndMemorySettingsSchema,
  JavaAndMemorySettingsSchemaInput,
  JavaAndMemorySettingsSchemaOutput,
} from '../model/javaAndMemorySettingsSchema';

import { getDisplayValue } from '../model/javaAndMemoryDisplay';
import { OverridableTextField } from './OverridableTextField';

type Props = {
  form: FormStore<typeof JavaAndMemorySettingsSchema>;
  overridable?: boolean;
  defaultValues?: Accessor<
    Partial<JavaAndMemorySettingsSchemaInput> | undefined
  >;
  onChangePartial: (values: Partial<JavaAndMemorySettingsSchemaOutput>) => void;
};

export const LaunchArgsFieldSection: Component<Props> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Field of={props.form} path={['overrideLaunchArgs']}>
      {(overrideLaunchArgs) => (
        <Field of={props.form} path={['launchArgs']}>
          {(field) => (
            <OverridableTextField
              label={t('instanceSettings.javaArguments')}
              overrideLabel={t('instanceSettings.customArguments')}
              placeholder={t('instanceSettings.enterArguments')}
              overridable={
                props.overridable && overrideLaunchArgs.input !== undefined
              }
              isOverridden={overrideLaunchArgs.input as boolean | undefined}
              value={getDisplayValue(
                props.overridable,
                field.input as string | undefined,
                overrideLaunchArgs.input as boolean | undefined,
                props.defaultValues?.()?.launchArgs ?? '',
              )}
              onOverrideChange={(value) => {
                setInput(props.form, {
                  path: ['overrideLaunchArgs'],
                  input: value,
                });
                props.onChangePartial({ overrideLaunchArgs: value });
              }}
              inputProps={{
                ...field.props,
                type: 'text',
                onBlur: () => {
                  field.props.onBlur?.();

                  if (!isDirty(props.form, { path: ['launchArgs'] })) {
                    return;
                  }

                  props.onChangePartial({
                    launchArgs: getInput(props.form, { path: ['launchArgs'] }),
                  });
                },
              }}
            />
          )}
        </Field>
      )}
    </Field>
  );
};
