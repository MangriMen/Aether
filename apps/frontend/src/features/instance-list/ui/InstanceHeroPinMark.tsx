import type { Component } from 'solid-js';

import IconMdiPin from '~icons/mdi/pin';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

/** Says that the instance of the block is here because it is pinned. */
export const InstanceHeroPinMark: Component = () => {
  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={t('home.hero.pinned')}
      as='span'
      role='img'
      tabindex={0}
      class='
        text-muted-foreground rounded-sm p-1 flex shrink-0
        focus-visible:ring-ring focus-visible:ring-2
        focus-visible:outline-none focus-visible:ring-inset
      '
      aria-label={t('home.hero.pinned')}
    >
      <IconMdiPin class='size-4 min-[1500px]:size-5' />
    </CombinedTooltip>
  );
};
