import { type Component, Show } from 'solid-js';

import type { Option } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedSelect, Skeleton } from '@/shared/ui-kit';

import type { ContentProviderEntry } from '../model/contentProviderMapper';

export interface ContentProviderSelectProps {
  options: Option<ContentProviderEntry>[];
  value: Option<ContentProviderEntry> | null | undefined;
  onChange: (value: Option<ContentProviderEntry> | null) => void;
  isLoading?: boolean;
}

export const ContentProviderSelect: Component<ContentProviderSelectProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <div class='gap-2 flex items-center'>
      <span class='text-muted-foreground'>{t('content.provider')}:</span>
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
          triggerLabel={t('content.provider')}
          optionValue='value'
          optionTextValue='name'
          options={props.options}
          value={props.value}
          onChange={props.onChange}
        />
      </Show>
    </div>
  );
};
