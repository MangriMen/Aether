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
import { RemoveInstanceGroup } from './RemoveInstanceGroup';

export type GeneralTabProps = InstanceSettingsTabProps & { class?: string };

export const GeneralTab: Component<GeneralTabProps> = (props) => {
  const others = omit(props, ...INSTANCE_SETTINGS_TAB_PROP_KEYS);

  const editInstanceIcon = useEditInstanceIcon();

  const { initialValues, onRename, onIconChange, onRollCube } =
    useGeneralSettingsHandler({
      instance: () => props.instance,
      editInstance: (args) => props.editInstance(args),
      editInstanceIcon: editInstanceIcon.mutate,
    });

  return (
    <>
      <SettingsGroup class='p-4'>
        <GeneralSettingsForm
          realIconSrc={props.instance.iconPath ?? undefined}
          cube={props.instance}
          initialValues={initialValues}
          onRename={onRename}
          onIconChange={onIconChange}
          onRollCube={onRollCube}
          {...others}
        />
      </SettingsGroup>
      {/* At the very bottom of the tab, away from what is changed often. */}
      <RemoveInstanceGroup class='mt-auto' instance={props.instance} />
    </>
  );
};
