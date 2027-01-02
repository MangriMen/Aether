import type { ComponentProps } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { getInput, Form, Field } from '@formisch/solid/v2';
import { createSignal, type Component, omit } from 'solid-js';

import {
  InstanceIconDropdownButton,
  pickInstanceIcon,
  type InstanceCubeSource,
} from '@/features/instance';
import { createRevertingSave } from '@/features/instance-settings';
import { translateFormError, useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn, noop } from '@/shared/utils';

import type { GeneralSettingsSchemaInput } from '../model/generalSettingsSchema';

import {
  useGeneralSettingsForm,
  useResetGeneralSettingsFormValues,
} from '../lib/useGeneralSettingsForm';
import { validateInstanceName } from '../model/nameValidation';

export type GeneralSettingsFormProps = Omit<
  ComponentProps<'form'>,
  'onSubmit' | 'children'
> & {
  realIconSrc?: string;
  /** What the cube shows while the instance has no picture of its own. */
  cube?: InstanceCubeSource;
  initialValues: Accessor<Partial<GeneralSettingsSchemaInput> | undefined>;
  /** A returned promise that rejects puts the stored name back into the field. */
  onRename?: (name: string) => Promise<unknown> | void;
  onIconChange?: (path: string | null) => unknown;
  onRollCube?: () => void;
};

export const GeneralSettingsForm: Component<GeneralSettingsFormProps> = (
  props,
) => {
  const others = omit(
    props,
    'realIconSrc',
    'cube',
    'initialValues',
    'onRename',
    'onIconChange',
    'onRollCube',
    'class',
  );

  const [{ t }] = useTranslation();

  const form = useGeneralSettingsForm();
  const revertName = useResetGeneralSettingsFormValues(form, () =>
    props.initialValues(),
  );

  const [nameError, setNameError] = createSignal<string>();

  const saveName = createRevertingSave<string>(
    () => props.onRename,
    revertName,
  );

  // The name is saved as the field loses focus: only a valid, changed one is sent.
  const handleNameBlur = () => {
    const input = getInput(form, { path: ['name'] }) ?? '';
    const result = validateInstanceName(input);

    if (!result.valid) {
      setNameError(result.message);
      revertName();

      return;
    }

    setNameError(undefined);

    if (result.name !== props.initialValues()?.name) {
      // Deferred by it, so that the cleared error shows before the save ends.
      saveName(result.name);
    }
  };

  const handleSelectIcon = async () => {
    const file = await pickInstanceIcon(t('common.imageFilter') ?? '');

    if (!file) {
      return;
    }

    props.onIconChange?.(file);
  };

  const handleRemoveIcon = () => {
    props.onIconChange?.(null);
  };

  return (
    <Form
      of={form}
      class={cn('flex flex-col', props.class)}
      onSubmit={noop}
      {...others}
    >
      <div class='gap-4 flex'>
        <InstanceIconDropdownButton
          src={props.realIconSrc}
          cube={props.cube}
          onSelectIcon={handleSelectIcon}
          onRemoveIcon={handleRemoveIcon}
          onRollCube={props.onRollCube}
        />
        <Field of={form} path={['name']}>
          {(field) => (
            <CombinedTextField
              class='grow'
              label={t('common.name')}
              value={(field.input as string) ?? ''}
              errorMessage={translateFormError(t, nameError())}
              inputProps={{
                type: 'text',
                maxlength: 64,
                ...field.props,
                onInput: (e) => {
                  field.props.onInput?.(e);

                  // Drop the stale error as soon as the typed name is valid.
                  if (validateInstanceName(e.currentTarget.value).valid) {
                    setNameError(undefined);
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
