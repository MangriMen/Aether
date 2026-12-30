import type { JSX } from '@solidjs/web';
import type { Accessor, Component } from 'solid-js';

import { createForm, Field, Form, getInput } from '@formisch/solid/v2';
import { createMemo, Show } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { useInstances } from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { translateFormError, useTranslation } from '@/shared/i18n';
import { CombinedTextField, LabeledField, LoadError } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { CreateInstanceChoices } from '../model/instanceChoices';

import { createInstanceIcon } from '../lib/createInstanceIcon';
import { createInstanceSelection } from '../lib/createInstanceSelection';
import { CreateCustomInstanceSchema } from '../model/createCustomInstanceSchema';
import { buildNewInstance, defaultInstanceName } from '../model/newInstance';
import { CreateInstancePreview } from './CreateInstancePreview';
import { GameVersionSelect } from './GameVersionSelect';
import { LoaderChipsToggleGroup } from './LoaderChipsToggleGroup';
import { LoaderVersionSelect } from './LoaderVersionSelect';

export type CreateInstanceFormProps = {
  choices: CreateInstanceChoices;
  /** The form creates nothing itself; it stays busy until this settles. */
  onSubmit: (instance: NewInstance) => Promise<unknown> | void;
  /** The buttons under the fields, with a `type='submit'` one among them. */
  footer: (canSubmit: Accessor<boolean>) => JSX.Element;
  class?: string;
};

export const CreateInstanceForm: Component<CreateInstanceFormProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const form = createForm({ schema: CreateCustomInstanceSchema });
  const selection = createInstanceSelection(() => props.choices);
  const icon = createInstanceIcon();
  const instances = useInstances();

  const takenNames = createMemo(
    () => new Set(instances.data()?.map((instance) => instance.name.trim())),
  );

  const loaderName = () => {
    const loader = selection.loader();

    return loader === 'vanilla' ? 'Minecraft' : MOD_LOADER_NAMES[loader];
  };

  const defaultName = () => {
    const version = selection.gameVersion().id;

    return version
      ? defaultInstanceName(loaderName(), version, takenNames())
      : '';
  };

  const typedName = () => (getInput(form, { path: ['name'] }) ?? '').trim();

  const subtitle = () =>
    typedName()
      ? `${loaderName()} ${selection.gameVersion().id ?? ''}`
      : (t('createInstance.renameLater') ?? '');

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

    await props.onSubmit(
      buildNewInstance({
        name,
        defaultName: defaultName(),
        loader: selection.loader(),
        gameVersion,
        loaderVersion: selection.loaderVersion(),
        iconPath: icon.path(),
      }),
    );
  };

  return (
    <Form
      of={form}
      class={cn('gap-4 grid grid-cols-[11rem_minmax(0,1fr)]', props.class)}
      onSubmit={handleSubmit}
    >
      <CreateInstancePreview
        name={typedName() || defaultName()}
        subtitle={subtitle()}
        iconUrl={icon.url()}
        onPickIcon={icon.pick}
        onRemoveIcon={icon.remove}
      />

      <div class='gap-3 flex min-w-0 flex-col'>
        <Field of={form} path={['name']}>
          {(field) => (
            <CombinedTextField
              label={t('common.name')}
              value={field.input ?? ''}
              errorMessage={translateFormError(t, field.errors?.[0])}
              inputProps={{
                maxlength: 64,
                type: 'text',
                placeholder: defaultName(),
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

        {/* The error takes the place of the lists it left empty: there is no room for both. */}
        <Show
          when={!selection.hasLoadError()}
          fallback={<LoadError variant='inline' onRetry={selection.retry} />}
        >
          <div class='gap-3 grid grid-cols-2'>
            <LabeledField label={t('common.gameVersion')}>
              <GameVersionSelect
                versions={selection.gameVersions()}
                value={selection.gameVersion().id}
                placeholder={
                  selection.isLoading()
                    ? (t('common.loading') ?? '')
                    : (t('createInstance.gameVersionPlaceholder') ?? '')
                }
                disabled={selection.isLoading()}
                includesSnapshots={selection.includesSnapshots()}
                snapshotsOnly={selection.hasOnlySnapshots()}
                onIncludesSnapshotsChange={selection.setIncludesSnapshots}
                onChange={selection.selectGameVersion}
              />
            </LabeledField>
            <LabeledField label={t('createInstance.loaderVersion')}>
              <LoaderVersionSelect
                loader={selection.loader()}
                versions={selection.loaderVersions()}
                value={selection.loaderVersion()}
                disabled={selection.gameVersion().id === undefined}
                onChange={selection.selectLoaderVersion}
              />
            </LabeledField>
          </div>
        </Show>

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

        <div class='mt-auto'>{props.footer(canSubmit)}</div>
      </div>
    </Form>
  );
};
