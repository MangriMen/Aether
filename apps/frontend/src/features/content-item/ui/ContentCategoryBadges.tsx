import { For, type Component } from 'solid-js';

import { ContentCategoryIcon, useCategoryLabel } from '@/features/content';
import { Badge } from '@/shared/ui-kit';

export type ContentCategoryBadgesProps = {
  categories: string[];
};

export const ContentCategoryBadges: Component<ContentCategoryBadgesProps> = (
  props,
) => {
  const categoryLabel = useCategoryLabel();

  return (
    <div class='gap-1 flex flex-wrap'>
      <For each={props.categories}>
        {(category) => (
          <Badge variant='secondary' class='gap-1'>
            <ContentCategoryIcon category={category} class='shrink-0' />
            {categoryLabel(category)}
          </Badge>
        )}
      </For>
    </div>
  );
};
