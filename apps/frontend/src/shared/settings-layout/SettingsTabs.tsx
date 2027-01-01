import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import type { TabsContentProps, TabsTriggerProps } from '@/shared/ui-kit';

import {
  Button,
  CombinedTooltip,
  TabsContent,
  TabsTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useSettingsTabs } from './settingsTabsContext';

const TabButton = (props: TabsTriggerProps & { leadingIcon: Component }) => (
  <TabsTrigger
    {...props}
    as={Button}
    variant={null}
    class='gap-2 h-auto w-full shrink-0 justify-start overflow-hidden'
  />
);

export type SettingsTabsTriggerProps = {
  value: string;
  icon: Component;
  /** What `t` returns. */
  label: string | undefined;
  /** A mark that stays when the name is gone: at the end of the row, or on the icon. */
  badge?: JSX.Element;
};

/** A tab in `SettingsTabsColumn`: collapsed, its icon with the name in a tooltip. */
export const SettingsTabsTrigger: Component<SettingsTabsTriggerProps> = (
  props,
) => {
  const tabs = useSettingsTabs();

  return (
    <CombinedTooltip
      label={props.label}
      placement='right'
      disableTooltip={tabs.isExpanded()}
      as={TabButton}
      value={props.value}
      leadingIcon={props.icon}
      aria-label={props.label}
      // Also for the tab already shown, which is no change of tab. Not on the arrows, which
      // choose too: the list stays for them.
      onClick={() => tabs.dismiss()}
      // Kobalte takes Space for itself, so it makes no click.
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === ' ') {
          tabs.dismiss();
        }
      }}
    >
      {/* Visibility turns off only when its transition ends: the name is there until the
          edge of the narrowing list has covered it. */}
      <span
        class={cn(
          'min-w-0 duration-small overflow-hidden text-ellipsis transition-[visibility]',
          { invisible: !tabs.isExpanded() },
        )}
      >
        {props.label}
      </span>
      <span
        class={cn('pointer-events-none absolute flex items-center', {
          'inset-y-0 right-2': tabs.isExpanded(),
          'top-1 right-1': !tabs.isExpanded(),
        })}
      >
        {props.badge}
      </span>
    </CombinedTooltip>
  );
};

export const SettingsTabsContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TabsContentProps<T>>,
) => (
  <TabsContent
    {...props}
    class={cn(
      `
        min-w-0 pl-4 ease-custom-expo animate-in fade-in slide-in-from-bottom-12
        duration-small flex-1 overflow-y-auto
        data-[orientation=vertical]:mx-auto
      `,
      props.class,
    )}
  />
);
