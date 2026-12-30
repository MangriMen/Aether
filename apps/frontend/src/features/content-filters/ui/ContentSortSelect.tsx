import { type Component } from 'solid-js';

import type { ContentSearchSort } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui-kit';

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
    <Select<ContentSearchSort>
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
      itemComponent={(item) => (
        <SelectItem item={item.item}>{label(item.item.rawValue)}</SelectItem>
      )}
    >
      <SelectTrigger
        class='gap-1.5 whitespace-nowrap'
        aria-label={t('content.filters.sort.label')}
      >
        <SelectValue<ContentSearchSort>>
          {(state) => label(state.selectedOption())}
        </SelectValue>
      </SelectTrigger>
      <SelectContent />
    </Select>
  );
};
