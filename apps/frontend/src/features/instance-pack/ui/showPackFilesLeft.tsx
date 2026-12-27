import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { Button, closeToast, showToast } from '@/shared/ui-kit';

import { showPackFiles } from './showPackFiles';

export interface ShowPackFilesLeftParams {
  instanceId: Instance['id'];
  instanceName: string;
  count: number;
  t: TFunction;
}

/** Stays until closed, as an update takes a while; the texts are functions to follow the language. */
export const showPackFilesLeft = ({
  instanceId,
  instanceName,
  count,
  t,
}: ShowPackFilesLeftParams) => {
  const id = showToast({
    title: () => t('instance.packFiles.differ', { count }),
    description: instanceName,
    action: () => (
      <Button
        size='sm'
        variant='secondary'
        class='w-fit'
        onClick={() => {
          closeToast(id);
          showPackFiles(instanceId);
        }}
      >
        {t('instance.packFiles.choose')}
      </Button>
    ),
    persistent: true,
  });
};
