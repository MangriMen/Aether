import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import type { Version } from '@/features/minecraft';

import {
  ComboboxContent,
  useComboboxContext,
  type CollectionNode,
} from '@/shared/ui-kit';

import {
  GameVersionSearch,
  type GameVersionSearchProps,
} from './GameVersionSearch';

export type GameVersionListProps = GameVersionSearchProps & {
  row: Component<{
    item: CollectionNode<Version>;
    style?: JSX.CSSProperties;
  }>;
};

/** The open list of game versions: the search on top, the versions under it. */
export const GameVersionList: Component<GameVersionListProps> = (props) => {
  const combobox = useComboboxContext();

  // The focus goes back to the button the list was opened by, not into the search, which is gone.
  const handleCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    combobox.triggerRef()?.focus({ preventScroll: true });
    // The next opening starts with an empty search.
    combobox.setInputValue('');
  };

  return (
    <ComboboxContent<Version>
      // As wide as the field: left alone it takes the width the search input asks for.
      class='h-64 max-h-(--kb-popper-content-available-height) w-(--kb-popper-anchor-width)'
      virtualized
      onCloseAutoFocus={handleCloseAutoFocus}
      header={() => (
        <GameVersionSearch
          allVersions={props.allVersions}
          includesSnapshots={props.includesSnapshots}
          snapshotsOnly={props.snapshotsOnly}
          onIncludesSnapshotsChange={props.onIncludesSnapshotsChange}
        />
      )}
      itemComponent={(itemProps) => (
        <props.row item={itemProps.item} style={itemProps.style} />
      )}
    />
  );
};
