import type { DialogRootProps } from '@kobalte/core/dialog';
import type { Component } from 'solid-js';

import {
  createForm,
  setInput,
  getInput,
  reset,
  Form,
  Field,
} from '@formisch/solid/v2';
import {
  createEffect,
  createMemo,
  createSignal,
  Match,
  onFlush,
  Show,
  Switch,
  omit,
} from 'solid-js';

import type { NewInstance } from '@/features/instance';
import type { ModLoader } from '@/features/minecraft';

import { useCreateInstance } from '@/features/instance';
import { translateFormError, useTranslation } from '@/shared/i18n';
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CombinedTextField,
  DialogFooter,
  LabeledField,
  LoadError,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { LOADERS, LOADER_VERSION_TYPES } from '../model/constants';
import {
  CreateCustomInstanceSchema,
  type CreateCustomInstanceSchemaOutput,
} from '../model/createCustomInstanceSchema';
import { createLoaderManifests } from '../model/createLoaderManifests';
import { reconcileGameVersion } from '../model/gameVersionSelection';
import {
  filterGameVersions,
  filterGameVersionsForLoader,
  getLoaderVersionsForGameVersion,
} from '../model/utils';
import { AdvancedLoaderVersionFields } from './AdvancedLoaderVersionFields';
import { IncludeSnapshotsCheckbox } from './IncludeSnapshotsCheckbox';
import { LoaderChipsToggleGroup } from './LoaderChipsToggleGroup';
import { VirtualizedVersionSelect } from './VirtualizedVersionSelect';

export type CreateCustomInstanceProps = { class?: string } & Pick<
  DialogRootProps,
  'onOpenChange'
>;

export const CreateCustomInstance: Component<CreateCustomInstanceProps> = (
  props,
) => {
  const others = omit(props, 'class', 'onOpenChange');

  const [{ t }] = useTranslation();

  const form = createForm({
    schema: CreateCustomInstanceSchema,
    initialInput: {
      loader: 'vanilla',
      loaderVersionType: LOADER_VERSION_TYPES[0].value,
    },
  });

  const [isAdvanced, setIsAdvanced] = createSignal(false);

  const [shouldIncludeSnapshots, setShouldIncludeSnapshots] =
    createSignal(false);

  const manifests = createLoaderManifests(() =>
    getInput(form, { path: ['loader'] }),
  );

  const loaderVersions = createMemo(() =>
    getLoaderVersionsForGameVersion(
      getInput(form, { path: ['loader'] }),
      getInput(form, { path: ['gameVersion'] }),
      manifests.loaderVersions(),
    ),
  );

  const loaderGameVersions = createMemo(() =>
    filterGameVersionsForLoader(
      getInput(form, { path: ['loader'] }),
      manifests.gameVersions(),
      manifests.loaderVersions(),
    ),
  );

  const filteredGameVersions = createMemo(() =>
    filterGameVersions(loaderGameVersions(), shouldIncludeSnapshots()),
  );

  const createInstance = useCreateInstance();

  // The selected version is gone from the list once the loader or the snapshot filter
  // changes; keeping it would submit a pair the select no longer shows. The list is empty
  // while a manifest loads, so nothing is judged until it has.
  createEffect(
    () => {
      if (manifests.isLoading() || manifests.hasLoadError()) {
        return undefined;
      }

      const selected = getInput(form, { path: ['gameVersion'] });
      const next = reconcileGameVersion(
        selected,
        getInput(form, { path: ['loaderVersion'] }),
        filteredGameVersions(),
      );

      return next.gameVersion === selected ? undefined : next;
    },
    (next) => {
      if (!next) {
        return;
      }

      reset(form, { path: ['gameVersion'] });
      setInput(form, { path: ['loaderVersion'], input: next.loaderVersion });
    },
  );

  const handleAdvancedToggle = () => {
    if (isAdvanced()) {
      // The section's fields are hidden now, so they must not block or alter the submit.
      setInput(form, {
        path: ['loaderVersionType'],
        input: LOADER_VERSION_TYPES[0].value,
      });
      setInput(form, { path: ['loaderVersion'], input: undefined });
      setShouldIncludeSnapshots(false);
    }

    setIsAdvanced(!isAdvanced());
  };

  const handleSubmit = async (values: CreateCustomInstanceSchemaOutput) => {
    const payload: NewInstance = {
      name: values.name,
      gameVersion: values.gameVersion,
      modLoader: values.loader,
      // A version picked under "other" must not outlive a switch back to stable or latest.
      loaderVersion:
        values.loaderVersionType === 'other' ? values.loaderVersion : undefined,
    };

    // `mutate` holds writes queued before it: without onFlush the dialog closes only once the
    // creation ends.
    onFlush(() => props.onOpenChange?.(false));

    try {
      await createInstance.mutate(payload);
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <Form
      of={form}
      class={cn('gap-4 flex flex-col', props.class)}
      onSubmit={handleSubmit}
      {...others}
    >
      <Show when={manifests.hasLoadError()}>
        <LoadError variant='inline' onRetry={manifests.retry} />
      </Show>

      <Field of={form} path={['name']}>
        {(field) => (
          <CombinedTextField
            label={t('common.name')}
            value={field.input ?? ''}
            errorMessage={translateFormError(t, field.errors?.[0])}
            inputProps={{
              class: 'max-w-[36ch]',
              maxlength: 64,
              type: 'text',
              ...field.props,
            }}
          />
        )}
      </Field>

      <LabeledField label={t('common.loader')}>
        <Field of={form} path={['loader']}>
          {(field) => (
            <LoaderChipsToggleGroup
              loaders={LOADERS}
              value={field.input ?? ''}
              onChange={(value) => {
                setInput(form, {
                  path: ['loader'],
                  input: value as ModLoader,
                });
                setInput(form, {
                  path: ['loaderVersion'],
                  input: undefined,
                });
              }}
            />
          )}
        </Field>
      </LabeledField>

      <LabeledField label={t('common.gameVersion')}>
        <div class='gap-2 flex items-start'>
          <Field of={form} path={['gameVersion']}>
            {(field) => (
              <VirtualizedVersionSelect
                value={filteredGameVersions().find((v) => v.id === field.input)}
                class='max-w-[31.5ch]'
                placeholder={
                  manifests.isLoading()
                    ? t('common.loading')
                    : t('createInstance.gameVersionPlaceholder')
                }
                disabled={manifests.isLoading() || manifests.hasLoadError()}
                options={filteredGameVersions()}
                errorMessage={translateFormError(t, field.errors?.[0])}
                {...field.props}
                onChange={(value) => {
                  if (value) {
                    setInput(form, { path: ['gameVersion'], input: value.id });
                    setInput(form, {
                      path: ['loaderVersion'],
                      input: undefined,
                    });
                  }
                }}
              />
            )}
          </Field>
          <IncludeSnapshotsCheckbox
            class='mt-2'
            show={isAdvanced()}
            checked={shouldIncludeSnapshots()}
            onChange={(checked) => {
              setShouldIncludeSnapshots(checked);
            }}
          />
        </div>
      </LabeledField>

      <Collapsible
        open={
          isAdvanced() &&
          (getInput(form, { path: ['loader'] }) ?? '') !== 'vanilla'
        }
      >
        <CollapsibleContent class='p-2'>
          <AdvancedLoaderVersionFields
            form={form}
            versions={loaderVersions()}
          />
        </CollapsibleContent>
      </Collapsible>

      <DialogFooter>
        <Button
          class='mr-auto'
          variant='secondary'
          onClick={handleAdvancedToggle}
        >
          <Switch>
            <Match when={isAdvanced()}>
              {t('createInstance.hideAdvanced')}
            </Match>
            <Match when={!isAdvanced()}>
              {t('createInstance.showAdvanced')}
            </Match>
          </Switch>
        </Button>

        <Button
          type='submit'
          disabled={
            form.isSubmitting ||
            manifests.isLoading() ||
            manifests.hasLoadError()
          }
        >
          {t('common.create')}
        </Button>

        <Button variant='secondary' onClick={() => props.onOpenChange?.(false)}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </Form>
  );
};
