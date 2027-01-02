import type { Component } from 'solid-js';

import { Field } from '@formisch/solid/v2';
import { Show } from 'solid-js';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { CombinedTextField, LabeledField } from '@/shared/ui-kit';

import type { InstanceDraft } from '../lib/createInstanceDraft';

import { NAME_MAX_LENGTH } from '../model/createCustomInstanceSchema';
import { CreateInstanceVersionFields } from './CreateInstanceVersionFields';
import { LoaderChipsToggleGroup } from './LoaderChipsToggleGroup';

export type CreateInstanceFieldsProps = {
  draft: InstanceDraft;
};

/** The fields of a new instance, for a column of a form. */
export const CreateInstanceFields: Component<CreateInstanceFieldsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const missingVersion = () => {
    const { selection, choices } = props.draft;
    const { id, missing } = selection.gameVersion();

    return id && missing
      ? choices().missingVersionText(selection.loader(), missing, id)
      : '';
  };

  return (
    <>
      <Field of={props.draft.form} path={['name']}>
        {(field) => (
          <CombinedTextField
            label={t('common.name')}
            value={field.input ?? ''}
            errorMessage={translateFormError(t, field.errors?.[0])}
            inputProps={{
              maxlength: NAME_MAX_LENGTH,
              type: 'text',
              placeholder: props.draft.name.defaultName(),
              ...field.props,
            }}
          />
        )}
      </Field>

      <LabeledField label={t('common.loader')}>
        <LoaderChipsToggleGroup
          loaders={props.draft.choices().loaders()}
          value={props.draft.selection.loader()}
          onChange={props.draft.selection.selectLoader}
        />
      </LabeledField>

      <CreateInstanceVersionFields selection={props.draft.selection} />

      {/* Holds its line, so the dialog does not jump when there is something to say. Wide, for
          a refused picture too: in the narrow preview its reason would grow the dialog. */}
      <div class='min-h-5 text-sm'>
        <p role='status' class='text-muted-foreground'>
          {missingVersion()}
        </p>
        <Show when={props.draft.icon.error()}>
          <p role='alert' class='text-destructive-soft-foreground'>
            {props.draft.icon.error()}
          </p>
        </Show>
      </div>
    </>
  );
};
