import type { Component } from 'solid-js';

import { For, Show, omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import {
  CONTENT_TYPE_TO_TITLE,
  isContentType,
  type ContentType,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { Skeleton, Tabs, TabsList, TabsTrigger } from '@/shared/ui-kit';

export type ContentTypeTabsProps = Omit<KobalteDomProps<'div'>, 'onChange'> & {
  items: readonly ContentType[];
  value?: ContentType;
  defaultValue?: ContentType;
  isLoading?: boolean;
  disabled?: boolean;
  onChange: (contentType: ContentType) => void;
};

export const ContentTypeTabs: Component<ContentTypeTabsProps> = (props) => {
  const others = omit(
    props,
    'items',
    'value',
    'defaultValue',
    'isLoading',
    'onChange',
  );

  const [{ t }] = useTranslation();

  const handleChange = (value: string) => {
    if (isContentType(value)) {
      props.onChange(value);
    } else {
      logError(`Unknown content type received: ${value}`);
    }
  };

  return (
    <Tabs
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={handleChange}
      {...others}
    >
      <Show
        when={!props.isLoading}
        fallback={
          <div class='flex'>
            <Skeleton width={360} height={36} radius={6} />
          </div>
        }
      >
        <TabsList>
          <For each={props.items}>
            {(contentType) => (
              <TabsTrigger value={contentType}>
                {t(`content.${CONTENT_TYPE_TO_TITLE[contentType]}`)}
              </TabsTrigger>
            )}
          </For>
        </TabsList>
      </Show>
    </Tabs>
  );
};
