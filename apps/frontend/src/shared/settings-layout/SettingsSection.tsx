import type { JSX } from '@solidjs/web';

import { type Component, createUniqueId } from 'solid-js';

import { SettingsGroup } from './SettingsGroup';

export type SettingsSectionProps = {
  title: string | undefined;
  /** The settings of the group, as rows. */
  children: JSX.Element;
};

/** A group of settings under a small heading, which also names the group. */
export const SettingsSection: Component<SettingsSectionProps> = (props) => {
  const titleId = createUniqueId();

  return (
    <div class='gap-2 flex flex-col' role='group' aria-labelledby={titleId}>
      <h3 id={titleId} class='text-sm font-semibold text-muted-foreground'>
        {props.title}
      </h3>
      <SettingsGroup>{props.children}</SettingsGroup>
    </div>
  );
};
