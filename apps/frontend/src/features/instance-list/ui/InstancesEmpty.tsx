import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';

import { useTranslation } from '@/shared/i18n';
import { ARROW_NAV_ITEM_ATTRIBUTE, Button, EmptyState } from '@/shared/ui-kit';

import { useAddInstance } from '../lib/useAddInstance';

/** What the page is before the first instance. */
export const InstancesEmpty: Component = () => {
  const [{ t }] = useTranslation();
  const { create, openCatalog } = useAddInstance();

  return (
    <EmptyState
      class='col-span-full'
      title={t('home.empty.title')}
      description={t('home.empty.description')}
    >
      <div class='gap-2 flex flex-wrap justify-center'>
        {/* Marked like cards: the focus on them goes to the page that takes their place. */}
        <Button
          class='gap-1.5'
          {...{ [ARROW_NAV_ITEM_ATTRIBUTE]: '' }}
          onClick={create}
        >
          <IconMdiPlus aria-hidden='true' />
          {t('common.createInstance')}
        </Button>
        <Button
          variant='secondary'
          {...{ [ARROW_NAV_ITEM_ATTRIBUTE]: '' }}
          onClick={openCatalog}
        >
          {t('home.empty.catalog')}
        </Button>
      </div>
    </EmptyState>
  );
};
