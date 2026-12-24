import type { ComponentProps } from '@solidjs/web';

import { For, type Component, omit } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, useSettingsEntryLabel } from '@/shared/settings-layout';
import { Switch, SwitchControl, SwitchThumb } from '@/shared/ui-kit';

import {
  featureFlagsActions,
  useFeatureFlagsStore,
} from '../model/featureFlags';

export type FeatureFlagsEntryProps = ComponentProps<'div'> & SettingsEntryProps;

export const FeatureFlagsEntry: Component<FeatureFlagsEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <For
      each={featureFlagsActions.getBooleanFeatureFlags()}
      fallback={<SettingsEntry title={t('settings.noFlags')} {...props} />}
    >
      {(name) => (
        <SettingsEntry class='capitalize' title={name} {...props}>
          <BooleanFlagSwitch name={name} />
        </SettingsEntry>
      )}
    </For>
  );
};

type BooleanFlagSwitchProps = {
  name: string;
};

const BooleanFlagSwitch: Component<BooleanFlagSwitchProps> = (props) => {
  const others = omit(props, 'name');

  const [ff, setFf] = useFeatureFlagsStore();
  const labelProps = useSettingsEntryLabel();

  const value = () => ff[props.name] ?? false;

  const handleChange = (isChecked: boolean) => {
    const name = props.name;
    setFf((draft) => {
      draft[name] = isChecked;
    });
  };

  return (
    <Switch checked={value()} onChange={handleChange} {...others}>
      <SwitchControl {...labelProps}>
        <SwitchThumb />
      </SwitchControl>
    </Switch>
  );
};
