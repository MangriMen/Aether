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
    // Built anew for other types: a tab added to a living one registers after the value is
    // set, and Kobalte then reports another tab as picked.
    <Show
      when={!props.isLoading && props.items}
      keyed
      fallback={
        <div class='flex'>
          <Skeleton width={360} height={40} radius={8} />
        </div>
      }
    >
      {(items) => (
        <Tabs
          value={props.value}
          defaultValue={props.defaultValue}
          onChange={handleChange}
          {...others}
        >
          <TabsList>
            <For each={items}>
              {(contentType) => (
                <TabsTrigger value={contentType}>
                  {t(`content.${CONTENT_TYPE_TO_TITLE[contentType]}`)}
                </TabsTrigger>
              )}
            </For>
          </TabsList>
        </Tabs>
      )}
    </Show>
  );
};
