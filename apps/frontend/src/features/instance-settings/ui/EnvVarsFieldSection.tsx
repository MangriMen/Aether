import {
  setInput,
  isDirty,
  validate,
  Field,
  type FormStore,
} from '@formisch/solid/v2';
import { type Accessor, type Component } from 'solid-js';

import { translateFormError, useTranslation } from '@/shared/i18n';

import { getDisplayValue } from '../model/javaAndMemoryDisplay';
import {
  type JavaAndMemorySettingsSchema,
  type JavaAndMemorySettingsSchemaInput,
  type JavaAndMemorySettingsSchemaOutput,
} from '../model/javaAndMemorySettingsSchema';
import { OverridableTextField } from './OverridableTextField';

type Props = {
  form: FormStore<typeof JavaAndMemorySettingsSchema>;
  overridable?: boolean;
  defaultValues?: Accessor<
    Partial<JavaAndMemorySettingsSchemaInput> | undefined
  >;
  onChangePartial: (values: Partial<JavaAndMemorySettingsSchemaOutput>) => void;
};

export const EnvVarsFieldSection: Component<Props> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Field of={props.form} path={['overrideEnvVars']}>
      {(overrideEnvVars) => (
        <Field of={props.form} path={['envVars']}>
          {(field) => (
            <OverridableTextField
              label={t('instanceSettings.environmentVariables')}
              overrideLabel={t('instanceSettings.customEnvironmentVariables')}
              placeholder={t('instanceSettings.enterVariables')}
              overridable={
                props.overridable && overrideEnvVars.input !== undefined
              }
              isOverridden={overrideEnvVars.input as boolean | undefined}
              value={getDisplayValue(
                props.overridable,
                field.input as string | undefined,
                overrideEnvVars.input as boolean | undefined,
                props.defaultValues?.()?.envVars ?? '',
              )}
              onOverrideChange={(value) => {
                setInput(props.form, {
                  path: ['overrideEnvVars'],
                  input: value,
                });
                props.onChangePartial({ overrideEnvVars: value });
              }}
              errorMessage={translateFormError(t, field.errors?.[0])}
              inputProps={{
                ...field.props,
                type: 'text',
                onBlur: async () => {
                  field.props.onBlur?.();

                  const result = await validate(props.form);

                  if (
                    result.success &&
                    isDirty(props.form, { path: ['envVars'] })
                  ) {
                    props.onChangePartial({
                      envVars: result.output.envVars,
                    });
                  }
                },
              }}
            />
          )}
        </Field>
      )}
    </Field>
  );
};
