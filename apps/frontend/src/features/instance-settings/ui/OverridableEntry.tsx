import type { JSX } from '@solidjs/web';

import { type Component, Show } from 'solid-js';

import { SettingsEntry } from '@/shared/settings-layout';

import { InheritanceNote } from './InheritanceNote';
import { OverrideCheckbox } from './OverrideCheckbox';

export type OverridableEntryProps = {
  title: string | undefined;
  titleAddon?: JSX.Element;
  /** The setting of an instance, which may take the default value instead of its own. */
  overridable?: boolean;
  isInheritance?: boolean;
  overrideLabel?: string;
  /** `undefined` until the stored value is known: the checkbox waits for it. */
  isOverridden?: boolean;
  onOverrideChange?: (value: boolean) => void;
  /** The control, on a line of its own; the heading of a group of fields has none. */
  children?: JSX.Element;
};

export const OverridableEntry: Component<OverridableEntryProps> = (props) => {
  // Made once: the entry reads its description more than once.
  const note = <InheritanceNote isInheritance={props.isInheritance} />;

  return (
    <SettingsEntry
      title={props.title}
      titleAddon={props.titleAddon}
      description={props.overridable ? note : undefined}
      // The checkbox of an instance stands under the title, at the left edge, before the control.
      isStacked={props.overridable}
    >
      <Show when={props.overridable && props.isOverridden !== undefined}>
        <OverrideCheckbox
          class='text-sm'
          label={props.overrideLabel}
          checked={props.isOverridden}
          onChange={props.onOverrideChange}
        />
      </Show>
      {/* Asked by name: reading the children would make them a second time. */}
      <Show when={'children' in props}>
        <div class='gap-2 flex w-full flex-col'>{props.children}</div>
      </Show>
    </SettingsEntry>
  );
};
