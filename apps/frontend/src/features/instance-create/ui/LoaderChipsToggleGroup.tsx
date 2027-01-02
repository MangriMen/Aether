import type { Component } from 'solid-js';

import { createSignal, For } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';

import {
  CombinedTooltip,
  SelectionStripe,
  ToggleGroup,
  ToggleGroupItem,
} from '@/shared/ui-kit';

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

  const [chips, setChips] = createSignal<
    Partial<Record<ModLoader, HTMLButtonElement>>
  >({});

  return (
    <ToggleGroup
      // A tray under the chips, as wide as they are: they are one choice.
      class='bg-accent/control rounded-md relative flex-wrap justify-start self-start p-0.5'
      value={props.value}
      onChange={handleChange}
    >
      {/* By value: a chip keeps its focus while its reason changes. */}
      <For each={props.loaders.map((loader) => loader.value)}>
        {(value) => {
          const reason = () => find(value)?.unavailableReason;

          return (
            // Named, or the type is read from the ref instead of `as`.
            <CombinedTooltip<typeof ToggleGroupItem>
              as={ToggleGroupItem}
              ref={(element: HTMLButtonElement) =>
                setChips((all) => ({ ...all, [value]: element }))
              }
              value={value}
              label={reason()}
              disableTooltip={!reason()}
              // Not `disabled`, which takes the focus and the hover that show the reason.
              aria-disabled={reason() ? 'true' : undefined}
              aria-description={reason()}
              // With the padding of the tray, as high as a field.
              // The chosen one, as in Windows 11: a raised fill and the accent stripe.
              class='
                h-8
                aria-disabled:cursor-not-allowed aria-disabled:opacity-50
                aria-disabled:hover:bg-transparent
                data-pressed:bg-selected data-pressed:hover:bg-selected
              '
            >
              {find(value)?.name}
            </CombinedTooltip>
          );
        }}
      </For>
      <SelectionStripe item={chips()[props.value]} isVertical={false} />
    </ToggleGroup>
  );
};
