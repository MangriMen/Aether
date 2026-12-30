import type { Component } from 'solid-js';

import type { Version } from '@/features/minecraft';

import { ComboboxContent, useComboboxContext } from '@/shared/ui-kit';

import { GameVersionRow } from './GameVersionRow';
import {
  GameVersionSearch,
  type GameVersionSearchProps,
} from './GameVersionSearch';

export type GameVersionListProps = GameVersionSearchProps;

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
      header={() => <GameVersionSearch {...props} />}
      itemComponent={(itemProps) => (
        <GameVersionRow item={itemProps.item} style={itemProps.style} />
      )}
    />
  );
};
