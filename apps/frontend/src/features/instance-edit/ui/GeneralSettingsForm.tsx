import type { ComponentProps } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { setInput, getInput, Form, Field } from '@formisch/solid/v2';
import { open } from '@tauri-apps/plugin-dialog';
import { createSignal, type Component, omit, onFlush } from 'solid-js';

import { revertOnFailure } from '@/features/instance-settings';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn, noop } from '@/shared/utils';

import type {
  GeneralSettingsSchemaInput,
  GeneralSettingsSchemaOutput,
} from '../model/generalValidation';

import {
  useGeneralSettingsForm,
  useResetGeneralSettingsFormValues,
} from '../lib/useGeneralSettingsForm';
import {
  validateInstanceName,
  type InstanceNameValidation,
} from '../model/nameValidation';
import { InstanceIconDropdownButton } from './InstanceIconDropdownButton';

export type GeneralSettingsFormProps = Omit<
  ComponentProps<'form'>,
  'onSubmit' | 'children'
> & {
  realIconSrc?: string;
  initialValues: Accessor<Partial<GeneralSettingsSchemaInput> | undefined>;
  /** A returned promise that rejects puts the stored name back into the field. */
  onChangePartial?: (
    values: Partial<GeneralSettingsSchemaOutput>,
  ) => Promise<unknown> | void;
};

export const GeneralSettingsForm: Component<GeneralSettingsFormProps> = (
  props,
) => {
  const others = omit(
    props,
    'realIconSrc',
    'initialValues',
    'onChangePartial',
    'class',
  );

  const [{ t }] = useTranslation();

  const form = useGeneralSettingsForm();
  useResetGeneralSettingsFormValues(form, () => props.initialValues());

  const [nameErrorKey, setNameErrorKey] =
    createSignal<
      Extract<InstanceNameValidation, { valid: false }>['errorKey']
    >();

  const revertName = () => {
    const previousName = props.initialValues()?.name;

    if (previousName !== undefined) {
      setInput(form, { path: ['name'], input: previousName });
    }
  };

  // The name is saved as the field loses focus: only a valid, changed one is sent.
  const handleNameBlur = () => {
    const input = getInput(form, { path: ['name'] }) ?? '';
    const result = validateInstanceName(input);

    if (!result.valid) {
      setNameErrorKey(result.errorKey);
      revertName();

      return;
    }

    setNameErrorKey(undefined);

    if (result.name !== props.initialValues()?.name) {
      // The save is a mutation, which holds writes queued before it in the same tick: onFlush
      // lets the cleared error show before the save ends.
      onFlush(() =>
        revertOnFailure(
          props.onChangePartial?.({ name: result.name }),
          revertName,
        ),
      );
    }
  };

  const handleSelectIcon = async () => {
    let file: string | null;

    try {
      file = await open({
        multiple: false,
        directory: false,
        filters: [
          {
            name: t('common.imageFilter') ?? '',
            extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'],
          },
        ],
      });
    } catch (error) {
      logError('Failed to pick an icon:', error);
      return;
    }

    if (file === null || !file) {
      return;
    }

    setInput(form, { path: ['icon'], input: file });
    // The save is a mutation, which holds writes queued before it in the same tick: onFlush lets
    // the new icon show before the save ends.
    onFlush(() => props.onChangePartial?.({ icon: file }));
  };

  const handleRemoveIcon = () => {
    setInput(form, { path: ['icon'], input: null });
    onFlush(() => props.onChangePartial?.({ icon: null }));
  };

  return (
    <Form
      of={form}
      class={cn('flex flex-col', props.class)}
      onSubmit={noop}
      {...others}
    >
      <div class='gap-4 flex'>
        <Field of={form} path={['icon']}>
          {(_) => (
            <InstanceIconDropdownButton
              src={props.realIconSrc}
              onSelectIcon={handleSelectIcon}
              onRemoveIcon={handleRemoveIcon}
            />
          )}
        </Field>
        <Field of={form} path={['name']}>
          {(field) => (
            <CombinedTextField
              class='grow'
              label={t('common.name')}
              value={(field.input as string) ?? ''}
              errorMessage={nameErrorKey() ? t(nameErrorKey()!) : undefined}
              inputProps={{
                type: 'text',
                maxlength: 64,
                ...field.props,
                onInput: (e) => {
                  field.props.onInput?.(e);

                  // Drop the stale error as soon as the typed name is valid.
                  if (validateInstanceName(e.currentTarget.value).valid) {
                    setNameErrorKey(undefined);
                  }
                },
                onBlur: () => {
                  field.props.onBlur?.();
                  handleNameBlur();
                },
              }}
            />
          )}
        </Field>
      </div>
    </Form>
  );
};
