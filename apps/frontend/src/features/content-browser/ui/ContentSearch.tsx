import type { ComponentProps } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import type { CombinedTextFieldProps } from '@/shared/ui-kit';

import { CONTENT_TYPE_TO_TITLE, type ContentType } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type ContentSearchProps = CombinedTextFieldProps &
  ComponentProps<'div'> & {
    contentType?: ContentType;
    onSearch?: (query: string) => void;
  };

export const ContentSearch: Component<ContentSearchProps> = (props) => {
  const others = omit(props, 'contentType', 'onSearch', 'inputProps', 'class');

  const [{ t, locale }] = useTranslation();

  const searchPlaceholder = createMemo(() => {
    const searchText = t('common.search');
    const contentTypeText = props.contentType
      ? t(`content.${CONTENT_TYPE_TO_TITLE[props.contentType]}`)
      : t('content.title');

    // A title of its own elsewhere, so it is lowered in the middle of the phrase.
    return `${searchText} ${contentTypeText?.toLocaleLowerCase(locale())}`;
  });

  return (
    <CombinedTextField
      class={cn('w-full', props.class)}
      name='search'
      inputProps={{
        type: 'text',
        placeholder: searchPlaceholder(),
        ...props.inputProps,
      }}
      onChange={props.onSearch}
      {...others}
    />
  );
};
