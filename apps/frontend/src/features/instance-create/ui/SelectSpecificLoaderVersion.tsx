import { Show } from 'solid-js';

import type { ModdedLoaderVersion } from '@/features/minecraft';

import { useTranslation } from '@/shared/i18n';
import { Badge } from '@/shared/ui-kit';

import {
  VirtualizedVersionSelect,
  type VirtualizedVersionSelectProps,
} from './VirtualizedVersionSelect';

export type SelectSpecificLoaderVersionProps = Omit<
  VirtualizedVersionSelectProps<ModdedLoaderVersion>,
  'optionContent'
>;

export const SelectSpecificLoaderVersion = (
  props: SelectSpecificLoaderVersionProps,
) => {
  const [{ t }] = useTranslation();

  return (
    <VirtualizedVersionSelect<ModdedLoaderVersion>
      optionContent={(version) => (
        <div class='gap-2 inline-flex'>
          {version.id}
          <Show when={version.stable}>
            <Badge variant='default'>
              {t('createInstance.loaderVersionStable')}
            </Badge>
          </Show>
        </div>
      )}
      {...props}
    />
  );
};
