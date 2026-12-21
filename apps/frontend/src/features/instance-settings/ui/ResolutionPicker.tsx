import type { FormStore } from '@formisch/solid/v2';
import type { ComponentProps } from '@solidjs/web';

import { Field, setInput, isDirty, validate } from '@formisch/solid/v2';
import { type Component, omit } from 'solid-js';

import type { TFunction } from '@/shared/i18n';

import { useTranslation } from '@/shared/i18n';
import { LabeledField, StandaloneTextFieldErrorMessage } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { WindowSettingsSchema } from '../model/windowSettingsSchema';

import { InheritanceLabel } from './InheritanceLabel';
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

const knownErrors = [
  'instanceSettings.windowError.resolution.emptyValue',
  'instanceSettings.windowError.resolution.invalidValue',
  'instanceSettings.windowError.resolution.invalidRange',
] as const;

type ResolutionErrorKeys = (typeof knownErrors)[number];

function translateError(
  t: TFunction,
  error: string | undefined,
): string | undefined {
  if (!error) {
    return error;
  }

  if (knownErrors.includes(error as ResolutionErrorKeys)) {
    return t(error as ResolutionErrorKeys);
  }

  return error;
}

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

  const getWidthDisplayValue = (value: string | undefined) => {
    const defaultWidth = props.defaultWidth?.toString() ?? '';

    if (props.disabled && props.forceDefaultValuesOnDisabled) {
      return defaultWidth;
    }

    return value ?? defaultWidth;
  };

  const getHeightDisplayValue = (value: string | undefined) => {
    const defaultHeight = props.defaultHeight?.toString() ?? '';

    if (props.disabled && props.forceDefaultValuesOnDisabled) {
      return defaultHeight;
    }

    return value ?? defaultHeight;
  };

  return (
    <LabeledField
      class={cn('text-lg', props.class)}
      label={
        <InheritanceLabel
          label={t('instanceSettings.resolution')}
          inheritanceLabel={t('settings.usedFromDefaultSettings')}
          isInheritance={props.disabled && props.forceDefaultValuesOnDisabled}
        />
      }
      {...others}
    >
      <div class='gap-2 flex flex-col'>
        <div
          class='
            h-9 rounded-md bg-card/card pr-2
            focus-within:bg-background focus-within:ring-ring
            flex w-min items-center border
            focus-within:ring-2
          '
        >
          <div class='flex'>
            <Field of={props.form} path={['resolution', 'width']}>
              {(field) => (
                <ResolutionInput
                  value={getWidthDisplayValue(
                    field.input as string | undefined,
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

            <span class='mt-1 text-xl text-muted-foreground select-none'>
              &times;
            </span>

            <Field of={props.form} path={['resolution', 'height']}>
              {(field) => (
                <ResolutionInput
                  value={getHeightDisplayValue(
                    field.input as string | undefined,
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
          </div>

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
                  {translateError(t, width.errors?.[0] || height.errors?.[0])}
                </StandaloneTextFieldErrorMessage>
              )}
            </Field>
          )}
        </Field>
      </div>
    </LabeledField>
  );
};
