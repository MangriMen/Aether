import IconMdiAlert from '~icons/mdi/alert';
import { createMemo, For, Show, type Component } from 'solid-js';

import { type ContentItem, useCategoryLabel } from '@/features/content';
import { useTranslation } from '@/shared/i18n';

import { getContentCardTags } from '../model/contentCardTags';

export type ContentCardTagsProps = {
  item: ContentItem;
  /** Why the item does not fit the instance the page is for: said before the tags. */
  misfit?: string;
};

export const ContentCardTags: Component<ContentCardTagsProps> = (props) => {
  const [{ t }] = useTranslation();
  const categoryLabel = useCategoryLabel();

  const tags = createMemo(() =>
    getContentCardTags(props.item, categoryLabel, t('content.datapack') ?? ''),
  );

  return (
    // One line: a tag that does not fit wraps out of sight whole.
    <ul class='gap-1.5 mt-auto flex h-6 flex-wrap overflow-hidden'>
      <Show when={props.misfit}>
        <li class='gap-1 text-sm/6 bg-warning-soft text-warning-soft-foreground rounded-sm flex items-center px-2 whitespace-nowrap'>
          <IconMdiAlert class='shrink-0' />
          {props.misfit}
        </li>
      </Show>
      <For each={tags()}>
        {(tag) => (
          <li class='text-sm/6 bg-secondary/secondary text-muted-foreground rounded-sm px-2 whitespace-nowrap'>
            {tag}
          </li>
        )}
      </For>
    </ul>
  );
};
