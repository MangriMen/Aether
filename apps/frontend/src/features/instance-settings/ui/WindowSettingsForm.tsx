import type { ComponentProps } from '@solidjs/web';

import { setInput, Form, Field } from '@formisch/solid/v2';
import {
  createMemo,
  Show,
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
import { OverrideCheckbox } from './OverrideCheckbox';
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
      class={cn('gap-2 flex flex-col', props.class)}
      onSubmit={noop}
      {...others}
    >
      <Field of={form} path={['overrideWindowSettings']}>
        {(overrideWindowSettings) => {
          const isDisabled = createMemo(
            () => props.overridable && !overrideWindowSettings.input,
          );

          return (
            <>
              <Show
                when={
                  props.overridable &&
                  overrideWindowSettings.input !== undefined
                }
              >
                <OverrideCheckbox
                  class='mb-1'
                  label={t('instanceSettings.customWindowSettings')}
                  checked={overrideWindowSettings.input}
                  onOverrideChange={(value) => {
                    setInput(form, {
                      path: ['overrideWindowSettings'],
                      input: value,
                    });
                    handleOverrideChange(value);
                  }}
                />
              </Show>

              <ResolutionPicker
                form={form}
                disabled={isDisabled()}
                defaultWidth={props.defaultValues?.()?.resolution?.width}
                defaultHeight={props.defaultValues?.()?.resolution?.height}
                forceDefaultValuesOnDisabled
                onSubmit={handleResolutionSubmit}
              />
            </>
          );
        }}
      </Field>
    </Form>
  );
};
