import { createMemo, createSignal, For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, Checkbox, CombinedTextField } from '@/shared/ui-kit';

import {
  LONG_GROUP_SIZE,
  shownOptions,
  type FilterGroup,
} from '../model/filterGroups';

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
  // By value: an option of an unchanged value keeps its checkbox, and the focus on it.
  const values = createMemo(() => shown().map(({ value }) => value));
  const labels = createMemo(
    () => new Map(shown().map(({ value, label }) => [value, label])),
  );
  const hiddenCount = () => props.group.options.length - shown().length;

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
      <For each={values()}>
        {(value) => (
          <Checkbox
            class='min-h-7 py-1 w-full items-start'
            checked={props.group.selected.includes(value)}
            onChange={() => props.onToggle(value)}
            label={
              <span class='text-sm/4 min-w-0 block wrap-anywhere' dir='auto'>
                {labels().get(value)}
              </span>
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
