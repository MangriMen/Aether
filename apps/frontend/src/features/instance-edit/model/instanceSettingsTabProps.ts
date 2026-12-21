import type { EditInstance, Instance } from '@/features/instance';
import type { DefaultInstanceSettings } from '@/features/instance-defaults';

export type InstanceSettingsTabProps = {
  instance: Instance;
  editInstance: (args: { id: string; edit: EditInstance }) => Promise<unknown>;
  defaultSettings?: DefaultInstanceSettings;
};

/** What a tab omits from the props it hands to its root element: none of them is an attribute. */
export const INSTANCE_SETTINGS_TAB_PROP_KEYS = [
  'instance',
  'editInstance',
  'defaultSettings',
] as const satisfies readonly (keyof InstanceSettingsTabProps)[];
