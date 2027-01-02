import type { Component, ParentComponent } from 'solid-js';

import { For, Show } from 'solid-js';

import { getBrokenMessage, type RemovalPlan } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

const Section: ParentComponent<{ title?: string }> = (props) => (
  <div class='gap-1 flex flex-col'>
    <Show when={props.title}>
      <h3 class='text-sm font-medium'>{props.title}</h3>
    </Show>
    <ul class='rounded-md divide-y shrink-0 border'>{props.children}</ul>
  </div>
);

const Row: Component<{
  name: string;
  /** Beside the name. */
  note?: string;
  /** Under the name. */
  details?: string;
}> = (props) => (
  <li class='px-3 py-1.5 text-sm'>
    <div class='gap-3 flex items-baseline justify-between'>
      <span class='min-w-0 font-medium wrap-anywhere'>{props.name}</span>
      <Show when={props.note}>
        <span class='text-muted-foreground shrink-0'>{props.note}</span>
      </Show>
    </div>
    <Show when={props.details}>
      <div class='text-muted-foreground wrap-anywhere'>{props.details}</div>
    </Show>
  </li>
);

/** All that the question is about, by name; it scrolls, the buttons under it stay. */
export const RemovalList: Component<{ plan: RemovalPlan }> = (props) => {
  const [{ t }] = useTranslation();

  const readable = () => props.plan.remove.filter((item) => !item.isBroken);
  const damaged = () => props.plan.remove.filter((item) => item.isBroken);

  return (
    <div
      // A scroller has to be focusable to be scrolled by the keyboard.
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabindex={0}
      role='group'
      aria-label={t('home.selection.removeList')}
      class='
        mt-2 min-h-0 gap-3 rounded-md flex flex-col overflow-y-auto
        focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none
        focus-visible:ring-inset
      '
    >
      <Show when={readable().length}>
        <Section>
          <For each={readable()}>
            {(item) => (
              <Row
                name={item.name}
                note={[
                  !item.isBroken && item.isPinned
                    ? t('home.selection.pinned')
                    : undefined,
                  !item.isBroken && item.isInstalling
                    ? t('home.selection.installing')
                    : undefined,
                ]
                  .filter(Boolean)
                  .join(', ')}
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={damaged().length}>
        <Section title={t('home.selection.damaged')}>
          <For each={damaged()}>
            {(item) => (
              <Row
                name={item.name}
                details={
                  item.isBroken
                    ? [
                        getBrokenMessage(item.reason, t),
                        item.hasFolder
                          ? undefined
                          : t('home.selection.recordOnly'),
                      ]
                        .filter(Boolean)
                        .join(' ')
                    : undefined
                }
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={props.plan.keep.length}>
        <Section title={t('home.selection.kept')}>
          <For each={props.plan.keep}>
            {(item) => (
              <Row
                name={item.name}
                note={t(`home.selection.blocks.${item.block}`)}
              />
            )}
          </For>
        </Section>
      </Show>
    </div>
  );
};
