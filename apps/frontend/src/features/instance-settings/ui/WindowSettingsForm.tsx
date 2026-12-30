import type { ComponentProps } from '@solidjs/web';

import { setInput, Form, Field } from '@formisch/solid/v2';
import {
  createMemo,
  type Accessor,
  type Component,
  omit,
  onFlush,
} from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn, noop } from '@/shared/utils';

import type {
  WindowSettingsSchemaInput,
  WindowSettingsSchemaOutput,
} from '../model/windowSettingsSchema';

import { revertOnFailure } from '../lib/createFieldSync';
import {
  useResetWindowSettingsFormValues,
  useWindowSettingsForm,
} from '../lib/useWindowSettingsForm';
import { OverridableEntry } from './OverridableEntry';
import { ResolutionPicker } from './ResolutionPicker';

export type WindowSettingsFormProps = Omit<
  ComponentProps<'form'>,
  'onSubmit' | 'children'
> & {
  overridable?: boolean;
  initialValues: Accessor<Partial<WindowSettingsSchemaInput> | undefined>;
  defaultValues?: Accessor<Partial<WindowSettingsSchemaInput> | undefined>;
  /** A returned promise that rejects puts the stored values back into the fields. */
  onChangePartial?: (
    values: Partial<WindowSettingsSchemaOutput>,
  ) => Promise<unknown> | void;
};

export const WindowSettingsForm: Component<WindowSettingsFormProps> = (
  props,
) => {
  const others = omit(
    props,
    'overridable',
    'initialValues',
    'defaultValues',
    'onChangePartial',
    'class',
  );

  const [{ t }] = useTranslation();

  const form = useWindowSettingsForm();
  const revert = useResetWindowSettingsFormValues(form, props.initialValues);

  // The save is a mutation, which holds writes queued before it in the same tick: onFlush lets
  // the field's own write show before the save ends.
  const save = (values: Partial<WindowSettingsSchemaOutput>) =>
    onFlush(() =>
      revertOnFailure(props.onChangePartial?.(values), () => revert(values)),
    );

  const handleResolutionSubmit = (width: number, height: number) => {
    save({
      resolution: {
        width,
        height,
      },
    });
  };

  const handleOverrideChange = (value: boolean) => {
    save({
      overrideWindowSettings: value,
    });
  };

  return (
    <Form
      of={form}
      class={cn('flex flex-col divide-y', props.class)}
      onSubmit={noop}
      {...others}
    >
      <Field of={form} path={['overrideWindowSettings']}>
        {(overrideWindowSettings) => {
          const isDisabled = createMemo(
            () => props.overridable && !overrideWindowSettings.input,
          );

          return (
            <OverridableEntry
              title={t('instanceSettings.resolution')}
              overridable={props.overridable}
              isInheritance={isDisabled()}
              overrideLabel={t('instanceSettings.customWindowSettings')}
              isOverridden={overrideWindowSettings.input as boolean | undefined}
              onOverrideChange={(value) => {
                setInput(form, {
                  path: ['overrideWindowSettings'],
                  input: value,
                });
                handleOverrideChange(value);
              }}
            >
              <ResolutionPicker
                form={form}
                disabled={isDisabled()}
                defaultWidth={props.defaultValues?.()?.resolution?.width}
                defaultHeight={props.defaultValues?.()?.resolution?.height}
                forceDefaultValuesOnDisabled
                onSubmit={handleResolutionSubmit}
              />
            </OverridableEntry>
          );
        }}
      </Field>
    </Form>
  );
};
