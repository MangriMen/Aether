import { createMemo, createSignal, For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, Checkbox, CombinedTextField } from '@/shared/ui-kit';

import {
  hasCategoryIcons,
  LONG_GROUP_SIZE,
  shownOptions,
  type FilterGroup,
} from '../model/filterGroups';
import { ContentFilterOptionLabel } from './ContentFilterOptionLabel';

export type ContentFilterOptionsProps = {
  group: FilterGroup;
  onToggle: (value: string) => void;
};

export const ContentFilterOptions: Component<ContentFilterOptionsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const [isExpanded, setExpanded] = createSignal(false);
  const [search, setSearch] = createSignal('');

  const isLong = () => props.group.options.length > LONG_GROUP_SIZE;
  const shown = createMemo(() =>
    shownOptions(props.group, isExpanded(), search()),
  );
  const hiddenCount = () => props.group.options.length - shown().length;
  // Of all the options, not of the shown ones: a search must not move the names.
  const hasIconSlot = createMemo(() => hasCategoryIcons(props.group));

  return (
    <div class='gap-1 px-2 pb-2 flex flex-col items-start'>
      <Show when={isLong() && isExpanded()}>
        <CombinedTextField
          class='mb-1 w-full'
          value={search()}
          onChange={setSearch}
          inputProps={{
            type: 'search',
            placeholder: t('content.filters.search'),
            'aria-label': t('content.filters.searchIn', {
              group: props.group.title,
            }),
          }}
        />
      </Show>
      {/* By value: an unchanged one keeps its checkbox, and the focus on it. */}
      <For each={shown()} keyed={(option) => option.value}>
        {(option) => (
          <Checkbox
            class='min-h-7 py-1 w-full items-start'
            checked={props.group.selected.includes(option().value)}
            onChange={() => props.onToggle(option().value)}
            label={
              <ContentFilterOptionLabel
                option={option()}
                hasIconSlot={hasIconSlot()}
              />
            }
          />
        )}
      </For>
      <Show when={isLong()}>
        <Button
          variant='ghost'
          size='sm'
          class='-ml-3'
          aria-expanded={isExpanded() ? 'true' : 'false'}
          onClick={() => {
            setExpanded((expanded) => !expanded);
            setSearch('');
          }}
        >
          {isExpanded()
            ? t('content.filters.less')
            : t('content.filters.more', { count: hiddenCount() })}
        </Button>
      </Show>
    </div>
  );
};
