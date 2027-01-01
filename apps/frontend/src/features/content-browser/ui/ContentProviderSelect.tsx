import { type Component, Show } from 'solid-js';

import type { Option } from '@/shared/ui-kit';

import { providerKey } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { CombinedSelect, Skeleton } from '@/shared/ui-kit';

import {
  toProviderId,
  type ContentProviderEntry,
} from '../model/contentProviderMapper';

export interface ContentProviderSelectProps {
  options: Option<ContentProviderEntry>[];
  value: Option<ContentProviderEntry> | null | undefined;
  onChange: (value: Option<ContentProviderEntry> | null) => void;
  isLoading?: boolean;
  /** What is chosen; the source of the content by default. */
  label?: string;
}

export const ContentProviderSelect: Component<ContentProviderSelectProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const label = () => props.label ?? t('content.provider');

  return (
    <div class='gap-2 flex items-center'>
      <span class='text-muted-foreground'>{label()}:</span>
      <Show
        when={!props.isLoading}
        fallback={
          <div class='h-9 w-32 flex size-full'>
            <Skeleton radius={6} />
          </div>
        }
      >
        <CombinedSelect<Option<ContentProviderEntry>, never>
          // Named, with no tooltip: the word stands beside it.
          triggerLabel={label()}
          // A string: every entry would make the same key, and the first one would be chosen.
          optionValue={({ value }) => providerKey(toProviderId(value))}
          optionTextValue='name'
          disallowEmptySelection
          options={props.options}
          value={props.value}
          onChange={props.onChange}
        />
      </Show>
    </div>
  );
};
