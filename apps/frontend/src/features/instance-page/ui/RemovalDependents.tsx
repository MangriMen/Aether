import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  type Component,
} from 'solid-js';

import { useContentDependents, useInstanceContents } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { Checkbox, DialogScrollArea } from '@/shared/ui-kit';

import { toRemovalDependents } from '../model/removalDependents';
import { RemovalUnfold } from './RemovalUnfold';

export type RemovalDependentsProps = {
  instanceId: string;
  contentPaths: string[];
  /** Every file being removed is disabled: what needs them is without them already. */
  isRemovingOnlyDisabled: boolean;
  /** Told what the user chose to disable along with the removal, as the list shows it. */
  onDisableChange: (contentPaths: string[]) => void;
};

/**
 * In the question about a removal: what stays and needs the removed files, and whether to disable
 * it too. Nothing while that is looked up or cannot be told, and never that nothing needs them.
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

  const enabledPaths = () =>
    items()
      .filter((item) => !item.isDisabled)
      .map((item) => item.contentPath);
  const canDisable = () =>
    !props.isRemovingOnlyDisabled && enabledPaths().length > 0;
  const [isDisabling, setIsDisabling] = createSignal(false);

  createEffect(
    (): string[] => (canDisable() && isDisabling() ? enabledPaths() : []),
    (paths) => props.onDisableChange(paths),
  );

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
        <Show when={canDisable()}>
          <Checkbox
            class='self-start'
            checked={isDisabling()}
            onChange={setIsDisabling}
            label={t('instance.disableDependents')}
          />
        </Show>
      </div>
    </RemovalUnfold>
  );
};
