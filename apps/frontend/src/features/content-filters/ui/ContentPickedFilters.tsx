import IconMdiClose from '~icons/mdi/close';
import { createMemo, For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import type { FilterGroup } from '../model/filterGroups';

export type ContentPickedFiltersProps = {
  groups: FilterGroup[];
  onToggle: (group: FilterGroup, value: string) => void;
};

/** What is picked, above the list: seen with the panel closed, and taken back by a press. */
export const ContentPickedFilters: Component<ContentPickedFiltersProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const picked = createMemo(() =>
    props.groups
      .filter((group) => !group.isLocked)
      .flatMap((group) =>
        group.options
          .filter(({ value }) => group.selected.includes(value))
          .map((option) => ({ group, ...option })),
      ),
  );

  return (
    <Show when={picked().length > 0}>
      <ul class='gap-2 flex flex-wrap'>
        <For each={picked()}>
          {({ group, value, label }) => (
            <li class='min-w-0 flex max-w-full'>
              <Button
                variant='secondary'
                size='sm'
                class='max-w-full'
                aria-label={t('content.filters.remove', { name: label })}
                onClick={() => props.onToggle(group, value)}
              >
                <span class='min-w-0 truncate' dir='auto'>
                  {label}
                </span>
                <IconMdiClose class='size-4 shrink-0' />
              </Button>
            </li>
          )}
        </For>
      </ul>
    </Show>
  );
};
