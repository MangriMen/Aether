import type { JSX } from '@solidjs/web';

import { createForm, setInput, Form, Field } from '@formisch/solid/v2';
import { open } from '@tauri-apps/plugin-dialog';
import {
  createSignal,
  onFlush,
  type Accessor,
  type Component,
  omit,
} from 'solid-js';

import type { ImportInstance } from '@/features/instance';
import type {
  ImporterCapabilityMetadata,
  PluginMetadata,
} from '@/features/plugins';

import { useImportInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { BrowseTrailingIcon, CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useEnsurePluginAccess } from '../lib/useEnsurePluginAccess';
import {
  ImportInstanceSchema,
  type ImportInstanceSchemaOutput,
} from '../model/importInstanceValidation';

export type ImportInstanceFormProps = {
  pluginId: PluginMetadata['id'];
  importer: ImporterCapabilityMetadata;
  footerButtons: (isSubmitting: Accessor<boolean>) => JSX.Element;
  onSubmit?: () => void;
  class?: string;
};

export const ImportInstanceForm: Component<ImportInstanceFormProps> = (
  props,
) => {
  const others = omit(
    props,
    'pluginId',
    'importer',
    'footerButtons',
    'onSubmit',
    'class',
  );

  const [{ t }] = useTranslation();

  const form = createForm({
    schema: ImportInstanceSchema,
  });

  const importInstance = useImportInstance();
  const ensurePluginAccess = useEnsurePluginAccess();

  const [isSubmitting, setIsSubmitting] = createSignal(false);

  const handleSubmit = async (values: ImportInstanceSchemaOutput) => {
    // A second click while the import runs would only produce a DUPLICATE_REQUEST toast.
    if (isSubmitting()) {
      return;
    }

    // The access check runs a mutation in this same tick, and a mutation holds writes queued
    // before it: without onFlush the guard above would not see a second click while it runs.
    onFlush(() => setIsSubmitting(true));

    try {
      await submit(values);
    } finally {
      setIsSubmitting(false);
    }
  };

  const submit = async (values: ImportInstanceSchemaOutput) => {
    // The importer reads the file or downloads the URL: the plugin needs the folder or the host
    // first, and the user's yes for it. A path typed by hand is asked about just like a picked
    // one; a no, or a failed grant, starts no import.
    if (!(await ensurePluginAccess(props.pluginId, values.path))) {
      return;
    }

    const dto: ImportInstance = {
      pluginId: props.pluginId,
      importerId: props.importer.id,
      path: values.path,
    };

    // `mutate` holds writes queued before it: without onFlush the form closes only once the import ends.
    onFlush(() => props.onSubmit?.());

    try {
      await importInstance.mutate(dto);
    } catch (error) {
      // The mutation shows the error.
      logError('Failed to import the instance:', error);
    }
  };

  const handleBrowse = async () => {
    let picked: string | null;

    try {
      // An importer that reads a pack as a folder is given the folder itself; any other, the
      // file, and the folder it lies in.
      picked = await open({
        multiple: false,
        directory: props.importer.pickFolder,
      });
    } catch (error) {
      logError('Failed to pick what to import:', error);
      return;
    }

    if (picked) {
      setInput(form, { path: ['path'], input: picked });

      // Asked right after the pick, while the user knows what it was: the plugin is to read the
      // folder (the picked one, or the one holding the picked file), which also holds the rest
      // of the pack. A no is asked again on submit.
      ensurePluginAccess(props.pluginId, picked).catch(logError);
    }
  };

  return (
    <Form
      of={form}
      class={cn('gap-4 flex h-full grow flex-col', props.class)}
      onSubmit={handleSubmit}
      {...others}
    >
      <Field of={form} path={['path']}>
        {(field) => (
          <CombinedTextField
            label={props.importer.fieldLabel}
            name='path'
            value={field.input}
            errorMessage={
              field.errors?.[0] ? t('validation.pathRequired') : undefined
            }
            inputProps={{
              type: 'text',
              class: 'pr-9',
              ...field.props,
            }}
            trailingIcons={<BrowseTrailingIcon onBrowse={handleBrowse} />}
          />
        )}
      </Field>
      <div class='mt-auto'>{props.footerButtons(isSubmitting)}</div>
    </Form>
  );
};
