import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type InstanceGroupEmptyProps = {
  onAdd: () => void;
};

/** What stands under the header of a group with no members. */
export const InstanceGroupEmpty: Component<InstanceGroupEmptyProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <div class='gap-3 py-1 text-sm flex flex-wrap items-center'>
      <span class='text-muted-foreground'>{t('home.groups.empty')}</span>
      <Button variant='secondary' size='sm' onClick={() => props.onAdd()}>
        {t('home.groups.add')}
      </Button>
    </div>
  );
};
