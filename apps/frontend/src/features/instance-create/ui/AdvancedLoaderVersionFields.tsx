import type { FormStore } from '@formisch/solid/v2';
import type { Component } from 'solid-js';

import { Field, getInput, setInput } from '@formisch/solid/v2';
import { Show } from 'solid-js';

import type { ModdedLoaderVersion } from '@/features/minecraft';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { LabeledField } from '@/shared/ui-kit';

import type { CreateCustomInstanceSchema } from '../model/createCustomInstanceSchema';

import { LOADER_VERSION_TYPES } from '../model/constants';
import { LoaderVersionTypeChipsToggleGroup } from './LoaderVersionTypeChipsToggleGroup';
import { SelectSpecificLoaderVersion } from './SelectSpecificLoaderVersion';

export type AdvancedLoaderVersionFieldsProps = {
  form: FormStore<typeof CreateCustomInstanceSchema>;
  /** The loader versions of the selected loader and game version. */
  versions: ModdedLoaderVersion[];
};

export const AdvancedLoaderVersionFields: Component<
  AdvancedLoaderVersionFieldsProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <>
      <LabeledField label={t('createInstance.loaderVersion')}>
        <Field of={props.form} path={['loaderVersionType']}>
          {(field) => (
            <LoaderVersionTypeChipsToggleGroup
              loaderTypes={LOADER_VERSION_TYPES}
              value={field.input ?? ''}
              onChange={(value) => {
                if (value) {
                  setInput(props.form, {
                    path: ['loaderVersionType'],
                    input: value,
                  });
                }
              }}
            />
          )}
        </Field>
      </LabeledField>

      <Show
        when={
          (getInput(props.form, { path: ['loaderVersionType'] }) ?? '') ===
          'other'
        }
      >
        <Show
          // An untouched field holds '', not `undefined`.
          when={getInput(props.form, { path: ['gameVersion'] })}
          fallback={
            <span class='italic'>
              {t('createInstance.loaderVersionNoGameVersion')}
            </span>
          }
        >
          <LabeledField label={t('createInstance.loaderVersion')}>
            <Field of={props.form} path={['loaderVersion']}>
              {(field) => (
                <SelectSpecificLoaderVersion
                  placeholder={t('createInstance.loaderVersionPlaceholder')}
                  options={props.versions}
                  value={
                    props.versions.find((v) => v.id === field.input) ?? null
                  }
                  errorMessage={translateFormError(t, field.errors?.[0])}
                  {...field.props}
                  onChange={(value: ModdedLoaderVersion | null) => {
                    if (value) {
                      setInput(props.form, {
                        path: ['loaderVersion'],
                        input: value.id,
                      });
                    }
                  }}
                />
              )}
            </Field>
          </LabeledField>
        </Show>
      </Show>
    </>
  );
};
