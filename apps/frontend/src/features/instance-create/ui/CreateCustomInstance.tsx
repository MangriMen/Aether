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
  snapshot,
  Switch,
  omit,
} from 'solid-js';

import type { NewInstance } from '@/features/instance';
import type { ModdedLoaderVersion, ModLoader } from '@/features/minecraft';

import { useCreateInstance } from '@/features/instance';
import {
  useLoaderVersionManifest,
  useMinecraftVersionManifest,
} from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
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
import { reconcileGameVersion } from '../model/gameVersionSelection';
import { loaderManifestToMapped } from '../model/loaderManifestToMapped';
import {
  filterGameVersions,
  filterGameVersionsForLoader,
  getLoaderVersionsForGameVersion,
} from '../model/utils';
import {
  CreateCustomInstanceSchema,
  isValidationKey,
  type CreateCustomInstanceSchemaOutput,
} from '../model/validation';
import { IncludeSnapshotsCheckbox } from './IncludeSnapshotsCheckbox';
import { LoaderChipsToggleGroup } from './LoaderChipsToggleGroup';
import { LoaderVersionTypeChipsToggleGroup } from './LoaderVersionTypeChipsToggleGroup';
import { SelectGameVersion } from './SelectGameVersion';
import { SelectSpecificLoaderVersion } from './SelectSpecificLoaderVersion';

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

  const [isCreating, setIsCreating] = createSignal(false);

  const [isAdvanced, setIsAdvanced] = createSignal(false);

  const [shouldIncludeSnapshots, setShouldIncludeSnapshots] =
    createSignal(false);

  const versionManifest = useMinecraftVersionManifest();

  const forgeVersions = useLoaderVersionManifest(() => 'forge');
  const fabricVersions = useLoaderVersionManifest(() => 'fabric');
  const quiltVersions = useLoaderVersionManifest(() => 'quilt');
  const neoforgeVersions = useLoaderVersionManifest(() => 'neoforge');

  const mapLoaded = (query: typeof forgeVersions) =>
    createMemo(() => {
      const data = query.data;

      return data ? loaderManifestToMapped(data) : undefined;
    });

  const forgeVersionsMapped = mapLoaded(forgeVersions);
  const fabricVersionsMapped = mapLoaded(fabricVersions);
  const quiltVersionsMapped = mapLoaded(quiltVersions);
  const neoforgeVersionsMapped = mapLoaded(neoforgeVersions);

  const mappedLoaderVersions = () => ({
    fabric: fabricVersionsMapped(),
    forge: forgeVersionsMapped(),
    quilt: quiltVersionsMapped(),
    neoforge: neoforgeVersionsMapped(),
  });

  const loaderVersions = createMemo(() =>
    getLoaderVersionsForGameVersion(
      getInput(form, { path: ['loader'] }),
      getInput(form, { path: ['gameVersion'] }),
      mappedLoaderVersions(),
    ),
  );

  // Filtering the store would track a field of each of its thousands of versions, so the list is
  // a plain copy, taken again when the query gets new data (`dataUpdatedAt` stays 0 until then).
  const gameVersions = createMemo(() =>
    versionManifest.dataUpdatedAt > 0
      ? (snapshot(versionManifest.data?.versions) ?? [])
      : [],
  );

  const loaderGameVersions = createMemo(() =>
    filterGameVersionsForLoader(
      getInput(form, { path: ['loader'] }),
      gameVersions(),
      mappedLoaderVersions(),
    ),
  );

  const filteredGameVersions = createMemo(() =>
    filterGameVersions(loaderGameVersions(), shouldIncludeSnapshots()),
  );

  // Only the manifests the selected loader needs matter for the select.
  const activeQueries = () => {
    const loader = getInput(form, { path: ['loader'] });
    const loaderQuery = {
      fabric: fabricVersions,
      forge: forgeVersions,
      quilt: quiltVersions,
      neoforge: neoforgeVersions,
    }[loader as 'fabric' | 'forge' | 'quilt' | 'neoforge'];

    return loaderQuery ? [versionManifest, loaderQuery] : [versionManifest];
  };

  const hasLoadError = () => activeQueries().some((q) => q.isError);
  const isLoadingManifests = () =>
    !hasLoadError() && activeQueries().some((q) => q.isPending);

  const retryManifests = () => {
    for (const query of activeQueries()) {
      if (query.isError) {
        void query.refetch();
      }
    }
  };

  const createInstance = useCreateInstance();

  const formatError = (error: string | undefined) =>
    error !== undefined && isValidationKey(error) ? t(error) : error;

  // The selected version is gone from the list once the loader or the snapshot filter
  // changes; keeping it would submit a pair the select no longer shows. The list is empty
  // while a manifest loads, so nothing is judged until it has.
  createEffect(
    () => {
      if (isLoadingManifests() || hasLoadError()) {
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
    // `mutate` holds writes queued before it: without onFlush the flag and the dialog close would
    // show only once the creation ends.
    onFlush(() => setIsCreating(true));

    const payload: NewInstance = {
      name: values.name,
      gameVersion: values.gameVersion,
      modLoader: values.loader,
      // A version picked under "other" must not outlive a switch back to stable or latest.
      loaderVersion:
        values.loaderVersionType === 'other' ? values.loaderVersion : undefined,
    };

    onFlush(() => props.onOpenChange?.(false));

    try {
      await createInstance.mutate(payload);
    } catch {
      // The mutation shows the error.
    }

    setIsCreating(false);
  };

  return (
    <Form
      of={form}
      class={cn('gap-4 flex flex-col', props.class)}
      onSubmit={handleSubmit}
      {...others}
    >
      <Show when={hasLoadError()}>
        <LoadError
          variant='inline'
          message={t('common.loadFailed')}
          retryLabel={t('common.retry')}
          onRetry={retryManifests}
        />
      </Show>

      <Field of={form} path={['name']}>
        {(field) => (
          <CombinedTextField
            label={t('common.name')}
            value={field.input ?? ''}
            errorMessage={formatError(field.errors?.[0])}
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
              <SelectGameVersion
                value={filteredGameVersions().find((v) => v.id === field.input)}
                class='max-w-[31.5ch]'
                placeholder={
                  isLoadingManifests()
                    ? t('common.loading')
                    : t('createInstance.gameVersionPlaceholder')
                }
                disabled={isLoadingManifests() || hasLoadError()}
                options={filteredGameVersions()}
                errorMessage={formatError(field.errors?.[0])}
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
          <LabeledField label={t('createInstance.loaderVersion')}>
            <Field of={form} path={['loaderVersionType']}>
              {(field) => (
                <LoaderVersionTypeChipsToggleGroup
                  loaderTypes={LOADER_VERSION_TYPES}
                  value={field.input ?? ''}
                  onChange={(value) => {
                    if (value) {
                      setInput(form, {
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
              (getInput(form, { path: ['loaderVersionType'] }) ?? '') ===
              'other'
            }
          >
            <Show
              when={getInput(form, { path: ['gameVersion'] }) !== undefined}
              fallback={
                <span class='italic'>
                  {t('createInstance.loaderVersionNoGameVersion')}
                </span>
              }
            >
              <LabeledField label={t('createInstance.loaderVersion')}>
                <Field of={form} path={['loaderVersion']}>
                  {(field) => (
                    <SelectSpecificLoaderVersion
                      placeholder={t('createInstance.loaderVersionPlaceholder')}
                      options={loaderVersions()}
                      value={
                        loaderVersions().find((v) => v.id === field.input) ??
                        null
                      }
                      errorMessage={formatError(field.errors?.[0])}
                      {...field.props}
                      onChange={(value: ModdedLoaderVersion | null) => {
                        if (value) {
                          setInput(form, {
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
          disabled={isCreating() || isLoadingManifests() || hasLoadError()}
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
