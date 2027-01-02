import type { DialogRootProps } from '@kobalte/core/dialog';

import {
  createMemo,
  createSignal,
  For,
  omit,
  untrack,
  type Component,
} from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';

import {
  getInitialChoice,
  putNewFirst,
  type OptionalFile,
  type OptionalFilesChoice,
} from '../model/optionalFiles';
import { OptionalFileRow } from './OptionalFileRow';

export type OptionalFilesDialogProps = DialogRootProps & {
  files: OptionalFile[];
  header: string | undefined;
  /** In paragraphs. */
  description: string | undefined;
  allow: string | undefined;
  /** What follows the choice may lose the user's changes. */
  destructive?: boolean;
  /** `undefined`: the user has called it off. */
  onAnswer: (choice: OptionalFilesChoice | undefined) => void;
};

/** The choice of what to take of a pack, before the import or the update that brings it. */
export const OptionalFilesDialog: Component<OptionalFilesDialogProps> = (
  props,
) => {
  const others = omit(
    props,
    'files',
    'header',
    'description',
    'allow',
    'destructive',
    'onAnswer',
  );

  const [{ t }] = useTranslation();

  const [choice, setChoice] = createSignal(
    untrack(() => getInitialChoice(props.files)),
  );

  // In a pack not imported yet all are new, and the mark would tell nothing.
  const hasOldFiles = createMemo(() => props.files.some((file) => !file.isNew));

  const variant = () => (props.destructive ? 'destructive' : 'default');

  return (
    // The toast it may be opened from stays, and would lie over it in a small window.
    <Dialog {...others} coversToasts>
      <DialogContent class='flex flex-col overflow-hidden' variant={variant()}>
        <DialogHeader class='pr-8 shrink-0'>
          <DialogTitle class='wrap-anywhere'>{props.header}</DialogTitle>
          <DialogDescription class='whitespace-pre-line'>
            {props.description}
          </DialogDescription>
        </DialogHeader>
        <DialogScrollArea label={t('instance.optionalFiles.title')}>
          <ul class='flex flex-col'>
            <For each={putNewFirst(props.files)}>
              {(file) => (
                <OptionalFileRow
                  file={file}
                  isTaken={choice()[file.id] ?? false}
                  isMarkedNew={file.isNew && hasOldFiles()}
                  onTake={(isTaken) =>
                    setChoice((current) => ({ ...current, [file.id]: isTaken }))
                  }
                />
              )}
            </For>
          </ul>
        </DialogScrollArea>
        <DialogFooter class='shrink-0'>
          <Button variant={variant()} onClick={() => props.onAnswer(choice())}>
            {props.allow}
          </Button>
          <Button variant='secondary' onClick={() => props.onAnswer(undefined)}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
