import type { FormStore } from '@formisch/solid/v2';
import type { ComponentProps } from '@solidjs/web';

import { Field, setInput, isDirty, validate } from '@formisch/solid/v2';
import { type Component, omit } from 'solid-js';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { StandaloneTextFieldErrorMessage } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { WindowSettingsSchema } from '../model/windowSettingsSchema';

import { ResolutionInput } from './ResolutionInput';
import { ResolutionSelectButton } from './ResolutionSelectButton';

export type ResolutionFieldProps = Omit<
  ComponentProps<'div'>,
  'onChange' | 'onSubmit'
> & {
  form: FormStore<typeof WindowSettingsSchema>;
  defaultWidth?: number | string;
  defaultHeight?: number | string;
  forceDefaultValuesOnDisabled?: boolean;
  disabled?: boolean;
  errorMessage?: string;
  onSubmit?: (width: number, height: number) => void;
};

export const ResolutionPicker: Component<ResolutionFieldProps> = (props) => {
  const others = omit(
    props,
    'form',
    'defaultWidth',
    'defaultHeight',
    'onSubmit',
    'forceDefaultValuesOnDisabled',
    'disabled',
    'errorMessage',
    'class',
  );

  const [{ t }] = useTranslation();

  const handlePredefinedResolutionSubmit = ([width, height]: [
    number,
    number,
  ]) => {
    setInput(props.form, {
      path: ['resolution', 'width'],
      input: width.toString(),
    });
    setInput(props.form, {
      path: ['resolution', 'height'],
      input: height.toString(),
    });
    void handleResolutionSubmit();
  };

  const handleResolutionSubmit = async () => {
    const result = await validate(props.form);

    if (!result.success) {
      return;
    }

    if (
      !isDirty(props.form, { path: ['resolution', 'width'] }) &&
      !isDirty(props.form, { path: ['resolution', 'height'] })
    ) {
      return;
    }

    props.onSubmit?.(
      result.output.resolution.width,
      result.output.resolution.height,
    );
  };

  const getDisplayValue = (
    value: string | undefined,
    defaultValue: number | string | undefined,
  ) => {
    const fallback = defaultValue?.toString() ?? '';

    if (props.disabled && props.forceDefaultValuesOnDisabled) {
      return fallback;
    }

    return value ?? fallback;
  };

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <div class='gap-2 flex items-center'>
        <Field of={props.form} path={['resolution', 'width']}>
          {(field) => (
            <ResolutionInput
              value={getDisplayValue(
                field.input as string | undefined,
                props.defaultWidth,
              )}
              disabled={props.disabled}
              inputProps={{
                'aria-label': t('instanceSettings.resolutionWidth'),
                ...field.props,
                onBlur: () => {
                  field.props.onBlur?.();
                  void handleResolutionSubmit();
                },
              }}
            />
          )}
        </Field>

        <span class='text-sm text-muted-foreground select-none'>&times;</span>

        <Field of={props.form} path={['resolution', 'height']}>
          {(field) => (
            <ResolutionInput
              value={getDisplayValue(
                field.input as string | undefined,
                props.defaultHeight,
              )}
              disabled={props.disabled}
              inputProps={{
                'aria-label': t('instanceSettings.resolutionHeight'),
                ...field.props,
                onBlur: () => {
                  field.props.onBlur?.();
                  void handleResolutionSubmit();
                },
              }}
            />
          )}
        </Field>

        <ResolutionSelectButton
          disabled={props.disabled}
          onResolutionChange={handlePredefinedResolutionSubmit}
        />
      </div>

      <Field of={props.form} path={['resolution', 'width']}>
        {(width) => (
          <Field of={props.form} path={['resolution', 'height']}>
            {(height) => (
              <StandaloneTextFieldErrorMessage
                showError={
                  Boolean(width.errors?.length) ||
                  Boolean(height.errors?.length)
                }
              >
                {translateFormError(t, width.errors?.[0] || height.errors?.[0])}
              </StandaloneTextFieldErrorMessage>
            )}
          </Field>
        )}
      </Field>
    </div>
  );
};
