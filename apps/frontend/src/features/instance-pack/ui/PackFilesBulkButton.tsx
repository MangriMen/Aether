import { createMemo, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import {
  copiesToTake,
  type PackCopy,
  type PackCopySide,
  type PackFile,
} from '../model/packFiles';

export type PackFilesBulkButtonProps = {
  side: PackCopySide;
  files: PackFile[];
  disabled: boolean;
  onTake: (copies: PackCopy[]) => void;
};

/** Takes one side's version of every file that has another one in place. */
export const PackFilesBulkButton: Component<PackFilesBulkButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const copies = createMemo(() => copiesToTake(props.files, props.side));
  const isNothingToTake = () => copies().length === 0;

  return (
    <Button
      variant='secondary'
      class='aria-disabled:cursor-not-allowed aria-disabled:opacity-50'
      disabled={props.disabled}
      // Its own click leaves nothing to take: disabled, it would lose the focus.
      aria-disabled={isNothingToTake() ? 'true' : undefined}
      onClick={() => {
        if (!isNothingToTake()) {
          props.onTake(copies());
        }
      }}
    >
      {t(`instance.packFiles.all.${props.side}`)}
    </Button>
  );
};
