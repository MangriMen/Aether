import type { JSX } from '@solidjs/web';

import { createSignal, For, Show, type Accessor } from 'solid-js';

import { DialogDisclosure, DialogScrollArea } from '@/shared/ui-kit';

import type { ProviderId } from '../model/contentItem';
import type { ContentHrefParams } from '../model/contentSearchParams';

import { DependencyName } from './DependencyName';

/** More names than this are folded under their number. */
const SHOWN_AT_ONCE = 3;

export type DependencyListProps<Item> = {
  title: string | undefined;
  items: readonly Item[];
  providerId: ProviderId;
  linkParams?: ContentHrefParams;
  /** What can be done about one of them, beside its name. */
  action?: (item: Item, name: Accessor<string | undefined>) => JSX.Element;
};

/** Needed mods under one heading that says what happens to them. */
export const DependencyList = <
  Item extends { contentId?: string | null; fileName?: string | null },
>(
  props: DependencyListProps<Item>,
) => {
  const [wasOpened, setWasOpened] = createSignal(false);

  const names = () => (
    <ul>
      <For each={props.items}>
        {(item) => (
          <DependencyName
            contentId={item.contentId}
            fileName={item.fileName}
            providerId={props.providerId}
            linkParams={props.linkParams}
            action={
              props.action && ((name) => props.action?.(item, name) ?? null)
            }
          />
        )}
      </For>
    </ul>
  );

  return (
    <Show
      when={props.items.length > SHOWN_AT_ONCE}
      fallback={
        <div class='min-w-0'>
          <p class='text-muted-foreground'>{props.title}:</p>
          {names()}
        </div>
      }
    >
      <DialogDisclosure
        label={`${props.title}: ${props.items.length}`}
        onToggle={(isOpen) => setWasOpened((was) => was || isOpen)}
        // Names are links only on a page.
        isOnPage={Boolean(props.linkParams)}
      >
        {/* Each name asks the source: none before the list is looked at. */}
        <Show when={wasOpened()}>
          <DialogScrollArea class='max-h-36' label={props.title}>
            {names()}
          </DialogScrollArea>
        </Show>
      </DialogDisclosure>
    </Show>
  );
};
