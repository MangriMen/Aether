import { Show, type Component } from 'solid-js';

import type { ProviderId } from '../model/contentItem';
import type { ContentHrefParams } from '../model/contentSearchParams';

import { useDependencyName } from '../lib/useDependencyName';
import { createContentPageHref } from '../model/contentSearchParams';

export type DependencyNameProps = {
  contentId: string | null | undefined;
  fileName: string | null | undefined;
  providerId: ProviderId;
  /** Where the page of the mod opens from here; none in a dialog. */
  linkParams?: ContentHrefParams;
};

/** A needed mod by name: the source is asked for it, its file name stands in. */
export const DependencyName: Component<DependencyNameProps> = (props) => {
  const name = useDependencyName(
    () => props,
    () => props.providerId,
  );

  const href = () =>
    props.linkParams && props.contentId
      ? createContentPageHref(props.contentId, {
          ...props.linkParams,
          // A needed thing may belong to another section.
          contentType: undefined,
        })
      : undefined;

  return (
    <li class='min-w-0 wrap-anywhere'>
      <Show when={href()} fallback={<span class='line-clamp-2'>{name()}</span>}>
        {(link) => (
          <a
            href={link()}
            class='
              line-clamp-2 rounded-sm text-link
              hover:underline
              focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none
            '
          >
            {name()}
          </a>
        )}
      </Show>
    </li>
  );
};
