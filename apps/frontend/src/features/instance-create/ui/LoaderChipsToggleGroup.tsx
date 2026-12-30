import type { Component } from 'solid-js';

import { For } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';

import { CombinedTooltip, ToggleGroup, ToggleGroupItem } from '@/shared/ui-kit';

import type { LoaderChoice } from '../model/instanceChoices';

export type LoaderChipsToggleGroupProps = {
  loaders: LoaderChoice[];
  value: ModLoader;
  onChange: (value: ModLoader) => void;
};

export const LoaderChipsToggleGroup: Component<LoaderChipsToggleGroupProps> = (
  props,
) => {
  const find = (value: string) =>
    props.loaders.find((loader) => loader.value === value);

  const handleChange = (value: string | string[] | null) => {
    if (typeof value !== 'string') {
      return;
    }

    const loader = find(value);

    if (loader && !loader.unavailableReason) {
      props.onChange(loader.value);
    }
  };

  return (
    <ToggleGroup
      class='flex-wrap justify-start'
      value={props.value}
      onChange={handleChange}
    >
      {/* By value: a chip keeps its focus while its reason changes. */}
      <For each={props.loaders.map((loader) => loader.value)}>
        {(value) => {
          const reason = () => find(value)?.unavailableReason;

          return (
            <CombinedTooltip
              as={ToggleGroupItem}
              value={value}
              label={reason()}
              disableTooltip={!reason()}
              // Not `disabled`, which takes the focus and the hover that show the reason.
              aria-disabled={reason() ? 'true' : undefined}
              aria-description={reason()}
              class='
                aria-disabled:cursor-not-allowed aria-disabled:opacity-50
                aria-disabled:hover:bg-transparent
              '
            >
              {find(value)?.name}
            </CombinedTooltip>
          );
        }}
      </For>
    </ToggleGroup>
  );
};
