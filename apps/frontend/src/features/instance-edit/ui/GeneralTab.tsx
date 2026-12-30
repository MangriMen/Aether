import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useEditInstanceIcon } from '@/features/instance';
import { SettingsGroup } from '@/shared/settings-layout';

import { useGeneralSettingsHandler } from '../lib/useGeneralSettingsHandler';
import {
  INSTANCE_SETTINGS_TAB_PROP_KEYS,
  type InstanceSettingsTabProps,
} from '../model/instanceSettingsTabProps';
import { GeneralSettingsForm } from './GeneralSettingsForm';

export type GeneralTabProps = InstanceSettingsTabProps & { class?: string };

export const GeneralTab: Component<GeneralTabProps> = (props) => {
  const others = omit(props, ...INSTANCE_SETTINGS_TAB_PROP_KEYS);

  const editInstanceIcon = useEditInstanceIcon();

  const { initialValues, onRename, onIconChange } = useGeneralSettingsHandler({
    instance: () => props.instance,
    editInstance: (args) => props.editInstance(args),
    editInstanceIcon: editInstanceIcon.mutate,
  });

  return (
    <SettingsGroup>
      <GeneralSettingsForm
        class='p-4'
        realIconSrc={props.instance.iconPath ?? undefined}
        initialValues={initialValues}
        onRename={onRename}
        onIconChange={onIconChange}
        {...others}
      />
    </SettingsGroup>
  );
};
