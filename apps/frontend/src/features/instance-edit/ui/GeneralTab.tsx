import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useEditInstanceIcon } from '@/features/instance';

import { useGeneralSettingsHandler } from '../lib/useGeneralSettingsHandler';
import { type InstanceSettingsTabProps } from '../model/instanceSettingsTabs';
import { GeneralSettingsForm } from './GeneralSettingsForm';

export type GeneralTabProps = InstanceSettingsTabProps & { class?: string };

export const GeneralTab: Component<GeneralTabProps> = (props) => {
  const others = omit(props, 'instance', 'editInstance', 'defaultSettings');

  const editInstanceIcon = useEditInstanceIcon();

  const { initialValues, onChange } = useGeneralSettingsHandler({
    instance: () => props.instance,
    editInstance: () => props.editInstance,
    editInstanceIcon: () => editInstanceIcon.mutate,
  });

  return (
    <GeneralSettingsForm
      realIconSrc={props.instance.iconPath ?? undefined}
      initialValues={initialValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
