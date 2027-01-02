import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Checkbox } from '@/shared/ui-kit';

import type { OptionalFile } from '../model/optionalFiles';

export type OptionalFileRowProps = {
  file: OptionalFile;
  isTaken: boolean;
  isMarkedNew: boolean;
  onTake: (isTaken: boolean) => void;
};

export const OptionalFileRow: Component<OptionalFileRowProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <li class='py-1.5 text-sm'>
      <Checkbox
        class='w-full'
        checked={props.isTaken}
        onChange={props.onTake}
        label={
          <span class='font-medium wrap-anywhere'>
            {props.file.name}
            <Show when={props.isMarkedNew}>
              <span class='font-normal text-muted-foreground'>
                {' · '}
                {t('instance.optionalFiles.new')}
              </span>
            </Show>
          </span>
        }
        description={props.file.description}
      />
    </li>
  );
};
