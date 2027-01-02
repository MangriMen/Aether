import type { Component } from 'solid-js';

import { createEffect, onSettled, Show, untrack } from 'solid-js';

import type { Version } from '@/features/minecraft';

import { useTranslation } from '@/shared/i18n';
import { Checkbox, ComboboxInput, useComboboxContext } from '@/shared/ui-kit';

import { matchesVersion } from '../model/versions';

export type GameVersionSearchProps = {
  /** Snapshots included, whether the list shows them or not. */
  allVersions: Version[];
  includesSnapshots: boolean;
  /** The list has no release, so the snapshots cannot be hidden. */
  snapshotsOnly: boolean;
  onIncludesSnapshotsChange: (include: boolean) => void;
};

/** The top of the open list: the search, the switch for snapshots, and what was not found. */
export const GameVersionSearch: Component<GameVersionSearchProps> = (props) => {
  const [{ t }] = useTranslation();
  const combobox = useComboboxContext();

  let inputRef: HTMLInputElement | undefined;

  const collection = () => combobox.listState().collection();
  const query = () => combobox.inputValue() ?? '';

  const isEmpty = () => collection().getSize() === 0;
  const matchesHiddenSnapshot = () =>
    !props.includesSnapshots &&
    props.allVersions.some((version) => matchesVersion(version.id, query()));

  // The first match is highlighted, so that Enter takes it without an arrow pressed. The switch
  // makes another list, which starts from its top too, not from wherever the old one stood.
  createEffect(
    () => ({
      query: query(),
      includesSnapshots: props.includesSnapshots,
      first: collection().getFirstKey(),
    }),
    (next, previous) => {
      const isSwitched =
        !!previous && previous.includesSnapshots !== next.includesSnapshots;

      if (next.query || isSwitched) {
        // Kobalte reads its list here: the key is set once, for the list as it is now.
        untrack(() =>
          combobox.listState().selectionManager().setFocusedKey(next.first),
        );
      }
    },
  );

  onSettled(() => inputRef?.focus({ preventScroll: true }));

  return (
    <div class='border-b'>
      <ComboboxInput
        class='h-9 w-full flex-none border-b'
        aria-label={t('createInstance.versionSearch')}
        placeholder={t('createInstance.versionSearch')}
        ref={(element: HTMLInputElement) => {
          inputRef = element;
          // Tab goes on to the switch; the combobox would close the list instead.
          element.addEventListener('keydown', (event) => {
            if (event.key === 'Tab') {
              event.stopPropagation();
            }
          });
        }}
      />
      <Checkbox
        class='px-3 py-2 text-sm'
        label={t('createInstance.includeSnapshots')}
        checked={props.includesSnapshots}
        disabled={props.snapshotsOnly}
        onChange={props.onIncludesSnapshotsChange}
      />
      <div role='status' class='text-sm text-muted-foreground'>
        <Show when={isEmpty()}>
          <p class='px-3 pb-2'>
            {t('createInstance.versionNotFound')}
            <Show when={matchesHiddenSnapshot()}>
              {' '}
              {t('createInstance.versionHiddenSnapshots')}
            </Show>
          </p>
        </Show>
      </div>
    </div>
  );
};
