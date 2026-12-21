import type { Component } from 'solid-js';

import { For, omit } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';
import type { ToggleGroupRootProps, Option } from '@/shared/ui-kit';

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type LoaderChipsToggleGroupProps = ToggleGroupRootProps & {
  loaders: Option<ModLoader>[];
  onChange: (value: ModLoader) => void;
};

export const LoaderChipsToggleGroup: Component<LoaderChipsToggleGroupProps> = (
  props,
) => {
  const others = omit(props, 'loaders', 'onChange', 'class');

  const handleChange = (value: string | string[] | null) => {
    if (!value || typeof value === 'object') {
      return;
    }

    props.onChange?.(value as ModLoader);
  };

  return (
    <ToggleGroup
      class={cn('justify-start', props.class)}
      onChange={handleChange}
      {...others}
    >
      <For each={props.loaders}>
        {(modLoader) => (
          <ToggleGroupItem value={modLoader.value}>
            {modLoader.name}
          </ToggleGroupItem>
        )}
      </For>
    </ToggleGroup>
  );
};
