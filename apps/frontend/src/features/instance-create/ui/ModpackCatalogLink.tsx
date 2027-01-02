import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type ModpackCatalogLinkProps = {
  /** Without it there is no way to the catalog, and no link. */
  onClick?: () => void;
};

/**
 * For those who wanted a ready pack. Goes first in the footer of a tab, which puts it on the
 * other side from the buttons.
 */
export const ModpackCatalogLink: Component<ModpackCatalogLinkProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <Show when={props.onClick}>
      <Button
        variant='link'
        // Out by its own padding: the text is on the line of the fields above.
        class='px-1 sm:mr-auto sm:-ml-1 text-muted-foreground'
        onClick={() => props.onClick?.()}
      >
        {t('createInstance.modpacksInCatalog')}
      </Button>
    </Show>
  );
};
