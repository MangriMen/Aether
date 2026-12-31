import { createMemo, For, Show, type Component } from 'solid-js';

import { useContentDependents, useInstanceContents } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { DialogScrollArea } from '@/shared/ui-kit';

import { toRemovalDependents } from '../model/removalDependents';
import { RemovalUnfold } from './RemovalUnfold';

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
    // In a low window the list gives up its height before the warnings above it do.
    <RemovalUnfold isOpen={hasItems()} class='min-h-0 shrink-999'>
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
          {t('instance.removeNeededByHint')}
          <Show when={!dependents.data()?.isComplete}>
            {' '}
            {t('instance.removeNeededByIncomplete')}
          </Show>
        </p>
      </div>
    </RemovalUnfold>
  );
};
