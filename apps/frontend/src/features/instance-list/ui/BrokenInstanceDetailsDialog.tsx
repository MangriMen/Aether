import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import {
  BrokenInstanceExplanation,
  type BrokenInstance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

export type BrokenInstanceDetailsDialogProps = {
  instance: BrokenInstance;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFolder: () => void;
  onRemove: () => void;
  /** Where the focus goes when the dialog closes: back to the card it came from. */
  onCloseAutoFocus?: (event: Event) => void;
};

/** What happened to a damaged instance, and what can be done. */
export const BrokenInstanceDetailsDialog: Component<
  BrokenInstanceDetailsDialogProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class='max-w-md' onCloseAutoFocus={props.onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t('instance.broken.title')}</DialogTitle>
          <DialogDescription class='font-medium break-all'>
            {props.instance.id}
          </DialogDescription>
        </DialogHeader>
        <BrokenInstanceExplanation instance={props.instance} />
        <DialogFooter>
          <Button variant='destructive' onClick={props.onRemove}>
            {t('common.remove')}
          </Button>
          <Show when={!isNil(props.instance.dir)}>
            <Button variant='outline' onClick={props.onOpenFolder}>
              {t('instance.openFolder')}
            </Button>
          </Show>
          <Button variant='secondary' onClick={() => props.onOpenChange(false)}>
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
