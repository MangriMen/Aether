import { type Component } from 'solid-js';

import type { ContentSearchSort } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import { CombinedSelect, SelectItem } from '@/shared/ui-kit';

export type ContentSortSelectProps = {
  options: ContentSearchSort[];
  value: ContentSearchSort;
  onChange: (sort: ContentSearchSort) => void;
};

export const ContentSortSelect: Component<ContentSortSelectProps> = (props) => {
  const [{ t }] = useTranslation();

  const label = (sort: ContentSearchSort): string =>
    t(`content.filters.sort.${sort}`) ?? sort;

  return (
    <CombinedSelect<ContentSearchSort, never>
      multiple={false}
      disallowEmptySelection
      options={props.options}
      optionTextValue={label}
      value={props.value}
      onChange={(sort) => {
        if (sort) {
          props.onChange(sort);
        }
      }}
      triggerLabel={t('content.filters.sort.label')}
      // For options that are plain strings the text of an item is the string itself.
      itemComponent={(item) => (
        <SelectItem item={item.item}>{label(item.item.rawValue)}</SelectItem>
      )}
    />
  );
};
