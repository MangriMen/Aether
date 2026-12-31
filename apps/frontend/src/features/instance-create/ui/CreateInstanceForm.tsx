import type { JSX } from '@solidjs/web';
import type { Accessor, Component } from 'solid-js';

import { createForm, Field, Form, getInput } from '@formisch/solid/v2';
import { Show } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { CombinedTextField, LabeledField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { CreateInstanceChoices } from '../model/instanceChoices';

import { createInstanceIcon } from '../lib/createInstanceIcon';
import { createInstanceName } from '../lib/createInstanceName';
import { createInstanceSelection } from '../lib/createInstanceSelection';
import {
  CreateCustomInstanceSchema,
  NAME_MAX_LENGTH,
} from '../model/createCustomInstanceSchema';
import { buildNewInstance } from '../model/newInstance';
import { CreateInstancePreview } from './CreateInstancePreview';
import { CreateInstanceVersionFields } from './CreateInstanceVersionFields';
import { LoaderChipsToggleGroup } from './LoaderChipsToggleGroup';

export type CreateInstanceFormProps = {
  choices: CreateInstanceChoices;
  /**
   * The form creates nothing itself; it stays busy until this settles. `false` says that nothing
   * was made and the form is to go on as before.
   */
  onSubmit: (instance: NewInstance) => Promise<boolean | void> | void;
  /** The buttons under the fields, with a `type='submit'` one among them. */
  footer: (canSubmit: Accessor<boolean>) => JSX.Element;
  /** The footer runs under the picture too: room for a sentence beside the buttons. */
  isFooterWide?: boolean;
  class?: string;
};

export const CreateInstanceForm: Component<CreateInstanceFormProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const form = createForm({ schema: CreateCustomInstanceSchema });
  const selection = createInstanceSelection(() => props.choices);
  const icon = createInstanceIcon();
  const instanceName = createInstanceName(
    () => (getInput(form, { path: ['name'] }) ?? '').trim(),
    selection,
  );

  const missingVersion = () => {
    const { id, missing } = selection.gameVersion();

    return id && missing
      ? props.choices.missingVersionText(selection.loader(), missing, id)
      : '';
  };

  const canSubmit = () =>
    !form.isSubmitting && selection.gameVersion().id !== undefined;

  const handleSubmit = async ({ name }: { name: string }) => {
    const gameVersion = selection.gameVersion().id;

    if (!gameVersion) {
      return;
    }

    const instance = buildNewInstance({
      name,
      defaultName: instanceName.defaultName(),
      loader: selection.loader(),
      gameVersion,
      loaderVersion: selection.loaderVersion(),
      iconPath: icon.path(),
    });

    instanceName.hold();

    if ((await props.onSubmit(instance)) === false) {
      instanceName.release();
    }
  };

  return (
    <Form
      of={form}
      class={cn(
        'gap-4 grid grid-cols-[11rem_minmax(0,1fr)]',
        {
          'gap-y-2 [@media(min-height:600px)]:gap-y-4 grid-rows-[1fr_auto]':
            props.isFooterWide,
        },
        props.class,
      )}
      onSubmit={handleSubmit}
    >
      <CreateInstancePreview
        name={instanceName.shownName()}
        subtitle={instanceName.subtitle()}
        iconUrl={icon.url()}
        onPickIcon={icon.pick}
        onRemoveIcon={icon.remove}
      />

      <div class='gap-2 [@media(min-height:600px)]:gap-3 flex min-w-0 flex-col'>
        <Field of={form} path={['name']}>
          {(field) => (
            <CombinedTextField
              label={t('common.name')}
              value={field.input ?? ''}
              errorMessage={translateFormError(t, field.errors?.[0])}
              inputProps={{
                maxlength: NAME_MAX_LENGTH,
                type: 'text',
                placeholder: instanceName.defaultName(),
                ...field.props,
              }}
            />
          )}
        </Field>

        <LabeledField label={t('common.loader')}>
          <LoaderChipsToggleGroup
            loaders={props.choices.loaders()}
            value={selection.loader()}
            onChange={selection.selectLoader}
          />
        </LabeledField>

        <CreateInstanceVersionFields selection={selection} />

        {/* Holds its line, so the dialog does not jump when there is something to say. Wide, for
            a refused picture too: in the narrow preview its reason would grow the dialog. */}
        <div class='min-h-5 text-sm'>
          <p role='status' class='text-muted-foreground'>
            {missingVersion()}
          </p>
          <Show when={icon.error()}>
            <p role='alert' class='text-destructive-soft-foreground'>
              {icon.error()}
            </p>
          </Show>
        </div>

        <Show when={!props.isFooterWide}>
          <div class='mt-auto'>{props.footer(canSubmit)}</div>
        </Show>
      </div>

      <Show when={props.isFooterWide}>
        <div class='col-span-full'>{props.footer(canSubmit)}</div>
      </Show>
    </Form>
  );
};
