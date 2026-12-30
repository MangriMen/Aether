import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import type { Version } from '@/features/minecraft';

import { useTranslation } from '@/shared/i18n';
import { ComboboxItem, type CollectionNode } from '@/shared/ui-kit';

export type GameVersionRowProps = {
  item: CollectionNode<Version>;
  style?: JSX.CSSProperties;
};

export const GameVersionRow: Component<GameVersionRowProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <ComboboxItem item={props.item} style={props.style}>
      <div class='gap-2 flex justify-between'>
        {props.item.rawValue.id}
        <Show when={props.item.rawValue.type === 'snapshot'}>
          <span class='text-muted-foreground'>
            {t('createInstance.snapshot')}
          </span>
        </Show>
      </div>
    </ComboboxItem>
  );
};
