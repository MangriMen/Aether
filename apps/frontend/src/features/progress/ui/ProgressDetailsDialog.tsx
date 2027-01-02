import type { DialogRootProps } from '@kobalte/core/dialog';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';

import { useProgressIndex } from '../model/progressStore';
import { ClearFinishedButton } from './ClearFinishedButton';
import { ProgressDetails } from './ProgressDetails';

export type ProgressDetailsDialogProps = DialogRootProps;

const WIDTH_KEY = 'aether:progress-dialog-width';

export const ProgressDetailsDialog = (props: ProgressDetailsDialogProps) => {
  const [{ t }] = useTranslation();

  const index = useProgressIndex();

  return (
    <Dialog {...props}>
      <DialogContent
        // A height of its own: rows that come and go do not move the window.
        class='
          [--dialog-inset:1rem] p-(--dialog-inset) flex h-[min(35rem,calc(100%-64px))]
          flex-col overflow-hidden
        '
        resizable
        resizeStorageKey={WIDTH_KEY}
        defaultWidth={680}
        minWidth={384}
      >
        <DialogHeader class='shrink-0 pr-8'>
          <DialogTitle>{t('progress.dialogTitle')}</DialogTitle>
        </DialogHeader>
        <DialogScrollArea
          class='flex-1 pl-1'
          label={t('progress.dialogTitle') ?? ''}
        >
          <ProgressDetails index={index} />
        </DialogScrollArea>
        {/* At the bottom under a few rows too: the window keeps its height. */}
        <DialogFooter class='mt-auto shrink-0 flex-row items-center'>
          <ClearFinishedButton />
          <Button
            class='ml-auto'
            variant='secondary'
            onClick={() => props.onOpenChange?.(false)}
          >
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
