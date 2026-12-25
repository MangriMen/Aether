import type { Component } from 'solid-js';

import { For, omit } from 'solid-js';

import type { ToggleGroupRootProps, Option } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type LoaderVersionTypeChipsToggleGroupProps = Exclude<
  ToggleGroupRootProps,
  'onChange'
> & {
  loaderTypes: Option<string>[];
  /** A choice that cannot be made for the selected versions. */
  disabledValue?: string;
};

export const LoaderVersionTypeChipsToggleGroup: Component<
  LoaderVersionTypeChipsToggleGroupProps
> = (props) => {
  const others = omit(props, 'loaderTypes', 'disabledValue', 'class');

  const [{ t }] = useTranslation();

  return (
    <ToggleGroup class={cn('justify-start', props.class)} {...others}>
      <For each={props.loaderTypes}>
        {(versionType) => (
          <ToggleGroupItem
            value={versionType.value}
            disabled={versionType.value === props.disabledValue}
          >
            {t(
              `createInstance.loaderVersion${versionType.name as 'Stable' | 'Latest' | 'Other'}`,
            )}
          </ToggleGroupItem>
        )}
      </For>
    </ToggleGroup>
  );
};
