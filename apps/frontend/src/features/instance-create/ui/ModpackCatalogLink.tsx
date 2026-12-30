import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type ModpackCatalogLinkProps = {
  onClick: () => void;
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
    <Button
      variant='link'
      class='px-1 sm:mr-auto text-muted-foreground'
      onClick={() => props.onClick()}
    >
      {t('createInstance.modpacksInCatalog')}
    </Button>
  );
};
