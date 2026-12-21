import type { ComponentProps } from '@solidjs/web';

import { Form, Field } from '@formisch/solid/v2';
import {
  For,
  Show,
  type Accessor,
  type Component,
  omit,
  onFlush,
} from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn, noop } from '@/shared/utils';

import { revertOnFailure } from '../lib/createFieldSync';
import {
  useHooksSettingsForm,
  useResetHooksSettingsFormValues,
} from '../lib/useHooksSettingsForm';
import { FIELDS_CONFIG } from '../model/hooksFields';
import {
  type HooksSettingsSchemaInput,
  type HooksSettingsSchemaOutput,
} from '../model/hooksSettingsSchema';
import { HookTextField } from './HookTextField';
import { InheritanceLabel } from './InheritanceLabel';
import { OverrideCheckbox } from './OverrideCheckbox';

const HINT_KEYS = [
  'instanceSettings.hookSettings.hints.syntax',
  'instanceSettings.hookSettings.hints.quotes',
  'instanceSettings.hookSettings.hints.builtins',
  'instanceSettings.hookSettings.hints.wrapper',
  'instanceSettings.hookSettings.hints.postExit',
] as const;

export type HooksSettingsFormProps = Omit<
  ComponentProps<'form'>,
  'onSubmit' | 'children'
> & {
  overridable?: boolean;
  initialValues: Accessor<Partial<HooksSettingsSchemaInput> | undefined>;
  defaultValues?: Accessor<Partial<HooksSettingsSchemaInput> | undefined>;
  /** A returned promise that rejects puts the stored values back into the fields. */
  onChangePartial?: (
    values: Partial<HooksSettingsSchemaOutput>,
  ) => Promise<unknown> | void;
};

export const HooksSettingsForm: Component<HooksSettingsFormProps> = (props) => {
  const others = omit(
    props,
    'overridable',
    'initialValues',
    'defaultValues',
    'onChangePartial',
    'class',
  );

  const [{ t }] = useTranslation();

  const form = useHooksSettingsForm();
  const revert = useResetHooksSettingsFormValues(form, () =>
    props.initialValues(),
  );

  // The save is a mutation, which holds writes queued before it in the same tick: onFlush lets
  // the field's own write show before the save ends.
  const save = (values: Partial<HooksSettingsSchemaOutput>) =>
    onFlush(() =>
      revertOnFailure(props.onChangePartial?.(values), () => revert(values)),
    );

  const handleOverrideChange = (value: boolean) => {
    save({ overrideHooks: value });
  };

  return (
    <Form
      of={form}
      class={cn('gap-2 flex flex-col', props.class)}
      onSubmit={noop}
      {...others}
    >
      <Field of={form} path={['overrideHooks']}>
        {(overrideHooks) => {
          const isOverridden = () => !!overrideHooks.input;
          const isDisabled = () => !!(props.overridable && !isOverridden());

          return (
            <>
              <InheritanceLabel
                label={t('instanceSettings.hookSettings.title')}
                inheritanceLabel={t('settings.usedFromDefaultSettings')}
                isInheritance={props.overridable && !isOverridden()}
              />
              <Show
                when={props.overridable && overrideHooks.input !== undefined}
              >
                <OverrideCheckbox
                  class='mb-1'
                  label={t('instanceSettings.customHooksSettings')}
                  checked={isOverridden()}
                  onOverrideChange={handleOverrideChange}
                />
              </Show>

              <ul class='text-xs text-muted-foreground mb-1 list-disc pl-4'>
                <For each={HINT_KEYS}>{(key) => <li>{t(key)}</li>}</For>
              </ul>

              <For each={FIELDS_CONFIG}>
                {(fieldConfig) => (
                  <HookTextField
                    fieldConfig={fieldConfig}
                    form={form}
                    isDisabled={isDisabled}
                    overrideHooksInput={overrideHooks.input}
                    onChangePartial={save}
                    defaultValues={props.defaultValues}
                    overridable={props.overridable}
                  />
                )}
              </For>
            </>
          );
        }}
      </Field>
    </Form>
  );
};
