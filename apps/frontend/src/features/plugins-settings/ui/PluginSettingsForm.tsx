import type { Accessor } from 'solid-js';

import { Form } from '@formisch/solid/v2';
import { type Component, omit, onFlush } from 'solid-js';

import type { RuntimeConfig } from '@/features/plugins';

import { useTranslation } from '@/shared/i18n';
import { cn, noop } from '@/shared/utils';

import type { PluginSettingsSchemaInput } from '../model/pluginSettingsSchema';

import {
  usePluginSettingsForm,
  useResetPluginSettingsFormValues,
} from '../lib/usePluginSettingsForm';
import { AllowedHost } from './AllowedHost';
import { AllowedHostsCustomItems } from './AllowedHostsCustomItems';
import { AllowedItems } from './AllowedItems';
import { AllowedPathsCustomItems } from './AllowedPathsCustomItems';
import { FixedItemsList } from './FixedItemsList';

export type PluginSettingsFormProps = {
  initialValues: Accessor<PluginSettingsSchemaInput | undefined>;
  runtimeConfig: RuntimeConfig;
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
    'disabled',
    'onChangePartial',
    'class',
  );

  const [{ t }] = useTranslation();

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
              />
            ) : undefined
          }
          customItems={
            <AllowedHostsCustomItems form={form} onChangePartial={save} />
          }
        />
        {/* No fixed folders from the manifest: the core does not mount `runtime.allowedPaths`,
            so listing them would show access the plugin does not have. */}
        <AllowedItems
          label={t('plugins.allowedPaths')}
          customItems={
            <AllowedPathsCustomItems form={form} onChangePartial={save} />
          }
        />
      </fieldset>
    </Form>
  );
};
