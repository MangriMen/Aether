import type { Accessor } from 'solid-js';

import { Form } from '@formisch/solid/v2';
import { type Component, omit } from 'solid-js';

import type { RuntimeConfig } from '@/features/plugins';

import { useTranslation } from '@/shared/i18n';
import { cn, noop } from '@/shared/utils';

import type { PluginSettingsSchemaInput } from '../model/pluginSettingsValidation';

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
  onChangePartial?: (values: PluginSettingsSchemaInput) => void;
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
  useResetPluginSettingsFormValues(form, props.initialValues);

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
            <AllowedHostsCustomItems
              form={form}
              onChangePartial={props.onChangePartial}
            />
          }
        />
        {/* No fixed folders from the manifest: the core does not mount `runtime.allowedPaths`,
            so listing them would show access the plugin does not have. */}
        <AllowedItems
          label={t('plugins.allowedPaths')}
          customItems={
            <AllowedPathsCustomItems
              form={form}
              onChangePartial={props.onChangePartial}
            />
          }
        />
      </fieldset>
    </Form>
  );
};
