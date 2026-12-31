import type { Accessor } from 'solid-js';

import { Form } from '@formisch/solid/v2';
import { type Component, createMemo, omit, onFlush } from 'solid-js';

import type { PluginSettingsView, RuntimeConfig } from '@/features/plugins';

import { useTranslation } from '@/shared/i18n';
import { cn, noop } from '@/shared/utils';

import type {
  AllowedPathValue,
  PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';

import {
  usePluginSettingsForm,
  useResetPluginSettingsFormValues,
} from '../lib/usePluginSettingsForm';
import {
  getEntryMark,
  getHiddenAccess,
  getPathMark,
} from '../model/unagreedAccess';
import { AllowedCustomItems } from './AllowedCustomItems';
import { AllowedHost } from './AllowedHost';
import { AllowedItems } from './AllowedItems';
import { AllowedPath } from './AllowedPath';
import { EditAllowedHost } from './EditAllowedHost';
import { EditAllowedPath } from './EditAllowedPath';
import { FixedItemsList } from './FixedItemsList';

const toHost = (input: unknown) => (input as string | undefined) ?? '';

// Read field by field, so that the row follows each of them.
const toPath = (input: unknown): AllowedPathValue => {
  const path = input as Partial<AllowedPathValue> | undefined;

  return {
    hostPath: path?.hostPath ?? '',
    pluginPath: path?.pluginPath ?? '',
    readOnly: path?.readOnly ?? true,
    ignoredReason: path?.ignoredReason,
  };
};

export type PluginSettingsFormProps = {
  initialValues: Accessor<PluginSettingsSchemaInput | undefined>;
  runtimeConfig: RuntimeConfig;
  /** Tells which of the entries the user has not agreed to. */
  view: PluginSettingsView;
  disabled?: boolean;
  /** Resolves to whether `initialValues` were read back after the save. */
  onChangePartial?: (values: PluginSettingsSchemaInput) => Promise<boolean>;
  class?: string;
};

export const PluginSettingsForm: Component<PluginSettingsFormProps> = (
  props,
) => {
  const others = omit(
    props,
    'initialValues',
    'runtimeConfig',
    'view',
    'disabled',
    'onChangePartial',
    'class',
  );

  const [{ t }] = useTranslation();

  const hidden = createMemo(() => getHiddenAccess(props.view));
  const hostMark = (host: string) =>
    getEntryMark(props.view.unagreed.allowedHosts, host);
  const manifestHostMark = (host: string) =>
    props.view.agreedManifestHosts.includes(host) ? undefined : 'access';
  const pathMark = (path: AllowedPathValue) =>
    getPathMark(props.view.unagreed.allowedPaths, path);

  const form = usePluginSettingsForm();
  const refill = useResetPluginSettingsFormValues(form, props.initialValues);

  // The save is a mutation, which holds writes queued before it in the same tick: onFlush lets
  // the list's own write show before the save ends.
  const save = (values: PluginSettingsSchemaInput) =>
    onFlush(() => {
      // The mutation reports its own failure. A refused save is taken back; one that went
      // through is left as typed when the settings could not be read, as those are older.
      void props.onChangePartial?.(values).then((readBack) => {
        if (readBack) {
          refill();
        }
      }, refill);
    });

  return (
    <Form
      of={form}
      onSubmit={noop}
      class={cn('flex flex-1 grow flex-col', props.class)}
      {...others}
    >
      <fieldset
        class={cn('gap-2 flex-1 grow flex-col', {
          'text-muted-foreground': props.disabled,
        })}
        disabled={props.disabled}
      >
        <AllowedItems
          label={t('plugins.allowedHosts')}
          fixedItems={
            props.runtimeConfig.allowedHosts?.length ? (
              <FixedItemsList
                items={props.runtimeConfig.allowedHosts}
                item={AllowedHost}
                markOf={manifestHostMark}
              />
            ) : undefined
          }
          customItems={
            <AllowedCustomItems
              form={form}
              name='allowedHosts'
              item={AllowedHost}
              editItem={EditAllowedHost}
              toValue={toHost}
              markOf={hostMark}
              unagreedItems={hidden().allowedHosts}
              onChangePartial={save}
            />
          }
        />
        {/* No fixed folders from the manifest: the core does not mount `runtime.allowedPaths`,
            so listing them would show access the plugin does not have. */}
        <AllowedItems
          label={t('plugins.allowedPaths')}
          customItems={
            <AllowedCustomItems
              form={form}
              name='allowedPaths'
              item={AllowedPath}
              editItem={EditAllowedPath}
              toValue={toPath}
              markOf={pathMark}
              unagreedItems={hidden().allowedPaths}
              onChangePartial={save}
            />
          }
        />
      </fieldset>
    </Form>
  );
};
