import type { ComponentProps } from '@solidjs/web';
import type { Accessor, Component } from 'solid-js';

import { Form } from '@formisch/solid/v2';
import { omit, onFlush } from 'solid-js';

import { cn, noop } from '@/shared/utils';

import type {
  JavaAndMemorySettingsSchemaInput,
  JavaAndMemorySettingsSchemaOutput,
} from '../model/javaAndMemorySettingsSchema';

import { revertOnFailure } from '../lib/createFieldSync';
import {
  useJavaAndMemorySettingsForm,
  useResetJavaAndMemorySettingsForm,
} from '../lib/useJavaAndMemorySettingsForm';
import { EnvVarsFieldSection } from './EnvVarsFieldSection';
import { LaunchArgsFieldSection } from './LaunchArgsFieldSection';
import { MemoryFieldSection } from './MemoryFieldSection';

export type JavaAndMemorySettingsFormProps = Omit<
  ComponentProps<'form'>,
  'onSubmit' | 'children'
> & {
  overridable?: boolean;
  initialValues: Accessor<
    Partial<JavaAndMemorySettingsSchemaInput> | undefined
  >;
  defaultValues?: Accessor<
    Partial<JavaAndMemorySettingsSchemaInput> | undefined
  >;
  /** A returned promise that rejects puts the stored values back into the fields. */
  onChangePartial: (
    values: Partial<JavaAndMemorySettingsSchemaOutput>,
  ) => Promise<unknown> | void;
};

export const JavaAndMemorySettingsForm: Component<
  JavaAndMemorySettingsFormProps
> = (props) => {
  const others = omit(
    props,
    'overridable',
    'initialValues',
    'defaultValues',
    'onChangePartial',
    'class',
  );

  const form = useJavaAndMemorySettingsForm();
  const revert = useResetJavaAndMemorySettingsForm(form, props.initialValues);

  // The save is a mutation, which holds writes queued before it in the same tick: onFlush lets
  // the field's own write show before the save ends.
  const save = (values: Partial<JavaAndMemorySettingsSchemaOutput>) =>
    onFlush(() =>
      revertOnFailure(props.onChangePartial(values), () => revert(values)),
    );

  return (
    <Form
      of={form}
      class={cn('flex flex-col divide-y', props.class)}
      onSubmit={noop}
      {...others}
    >
      <MemoryFieldSection
        form={form}
        overridable={props.overridable}
        defaultValues={props.defaultValues}
        onChangePartial={save}
      />
      <LaunchArgsFieldSection
        form={form}
        overridable={props.overridable}
        defaultValues={props.defaultValues}
        onChangePartial={save}
      />
      <EnvVarsFieldSection
        form={form}
        overridable={props.overridable}
        defaultValues={props.defaultValues}
        onChangePartial={save}
      />
    </Form>
  );
};
