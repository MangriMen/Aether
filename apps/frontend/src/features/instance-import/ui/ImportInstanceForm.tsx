import type { JSX } from '@solidjs/web';

import { createForm, setInput, Form, Field } from '@formisch/solid/v2';
import { open } from '@tauri-apps/plugin-dialog';
import { onFlush, type Accessor, type Component, omit } from 'solid-js';

import type { ImportInstance } from '@/features/instance';
import type {
  ImporterCapabilityMetadata,
  PluginMetadata,
} from '@/features/plugins';

import { useImportInstance } from '@/features/instance';
import { translateFormError, useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { BrowseTrailingIcon, CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useEnsurePluginAccess } from '../lib/useEnsurePluginAccess';
import {
  ImportInstanceSchema,
  type ImportInstanceSchemaOutput,
} from '../model/importInstanceSchema';

export type ImportInstanceFormProps = {
  pluginId: PluginMetadata['id'];
  importer: ImporterCapabilityMetadata;
  footerButtons: (isSubmitting: Accessor<boolean>) => JSX.Element;
  onSubmit?: () => void;
  /** The list of importers stands beside the fields, in a grid the form shares. */
  isBesideList?: boolean;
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
    'isBesideList',
    'class',
  );

  const [{ t }] = useTranslation();

  const form = createForm({
    schema: ImportInstanceSchema,
  });

  const importInstance = useImportInstance();
  const ensurePluginAccess = useEnsurePluginAccess();

  // No guard against a second submit: the submit button is off while `form.isSubmitting`,
  // and an early return here would turn the flag off under the submit that still runs.
  const handleSubmit = async (values: ImportInstanceSchemaOutput) => {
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
      optionalFiles: null,
    };

    // `mutate` holds writes queued before it: without onFlush the form closes only once the import ends.
    onFlush(() => props.onSubmit?.());

    // The form's submitting state lasts as long as the import; the mutation shows the error.
    await importInstance.mutate(dto).catch(() => {});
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
      void ensurePluginAccess(props.pluginId, picked);
    }
  };

  return (
    <Form
      of={form}
      class={cn('gap-4 flex h-full grow flex-col', props.class, {
        'col-span-full row-span-full grid grid-cols-subgrid grid-rows-subgrid gap-x-6':
          props.isBesideList,
      })}
      onSubmit={handleSubmit}
      {...others}
    >
      <div
        class={cn('min-w-0', { 'col-start-2 row-start-1': props.isBesideList })}
      >
        <Field of={form} path={['path']}>
          {(field) => (
            <CombinedTextField
              label={props.importer.fieldLabel}
              name='path'
              value={field.input}
              errorMessage={translateFormError(t, field.errors?.[0])}
              inputProps={{
                type: 'text',
                class: 'pr-9',
                placeholder: t(
                  props.importer.pickFolder
                    ? 'createInstance.importPathFolder'
                    : 'createInstance.importPathFile',
                ),
                ...field.props,
              }}
              trailingIcons={<BrowseTrailingIcon onBrowse={handleBrowse} />}
            />
          )}
        </Field>
      </div>
      <div
        class={cn('mt-auto', {
          'col-span-full row-start-2': props.isBesideList,
        })}
      >
        {props.footerButtons(() => form.isSubmitting)}
      </div>
    </Form>
  );
};
