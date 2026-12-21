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

  const [{ t }] = useTranslation();

  const searchPlaceholder = createMemo(() => {
    const searchText = t('common.search');
    const contentTypeText = props.contentType
      ? t(`content.${CONTENT_TYPE_TO_TITLE[props.contentType]}`)
      : t('content.title');

    return `${searchText} ${contentTypeText}`;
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
