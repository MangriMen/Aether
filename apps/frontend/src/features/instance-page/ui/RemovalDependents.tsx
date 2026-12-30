import { createMemo, For, Show, type Component } from 'solid-js';

import { useContentDependents, useInstanceContents } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { DialogScrollArea } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { toRemovalDependents } from '../model/removalDependents';

export type RemovalDependentsProps = {
  instanceId: string;
  contentPaths: string[];
};

/**
 * In the question about a removal: what stays and needs the removed files. Nothing while that is
 * looked up or cannot be told, and never that nothing needs them.
 */
export const RemovalDependents: Component<RemovalDependentsProps> = (props) => {
  const [{ t }] = useTranslation();

  const dependents = useContentDependents(
    () => props.instanceId,
    () => props.contentPaths,
  );
  const contents = useInstanceContents(() => props.instanceId);

  const items = createMemo(() =>
    toRemovalDependents(
      dependents.data()?.contentPaths ?? [],
      contents.data() ?? {},
    ),
  );
  const hasItems = () => items().length > 0;
  const isSingle = () => props.contentPaths.length === 1;

  return (
    // Unfolds, so that the buttons of an open dialog glide and do not jump.
    <div
      // In a low window the list gives up its height before the warning above it does.
      class={cn(
        'min-h-0 shrink-999 grid transition-[grid-template-rows] duration-200',
        {
          'grid-rows-[0fr]': !hasItems(),
          'grid-rows-[1fr]': hasItems(),
        },
      )}
      aria-live='polite'
    >
      <div class='min-h-0 flex flex-col overflow-hidden'>
        <Show when={hasItems()}>
          <div class='min-h-0 gap-2 pt-4 flex flex-col text-base wrap-anywhere'>
            <p>
              {isSingle()
                ? t('instance.removeNeededBy')
                : t('instance.removeSelectionNeededBy')}
            </p>
            <DialogScrollArea
              class='max-h-36'
              label={t('instance.removeNeededByList')}
            >
              <ul>
                <For each={items()}>
                  {(item) => (
                    <li>
                      {item.name}
                      <Show when={item.isDisabled}>
                        <span class='text-muted-foreground'>
                          {' '}
                          ({t('instance.dependentDisabled')})
                        </span>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </DialogScrollArea>
            <p class='text-muted-foreground'>
              {isSingle()
                ? t('instance.removeNeededByHint')
                : t('instance.removeSelectionNeededByHint')}
              <Show when={!dependents.data()?.isComplete}>
                {' '}
                {t('instance.removeNeededByIncomplete')}
              </Show>
            </p>
          </div>
        </Show>
      </div>
    </div>
  );
};
