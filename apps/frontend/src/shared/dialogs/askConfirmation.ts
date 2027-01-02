import type { Component } from 'solid-js';

import { CombinedDialog } from '@/shared/ui-kit';

import { closeDialog, showDialog } from './globalDialog';

// Every dialog gets its own id, so several can be open at once without replacing each other.
let dialogCounter = 0;

/**
 * Asks the user a yes-or-no question in a dialog. Resolves with the answer; closing the dialog
 * any other way is a "no".
 */
export const askConfirmation = (texts: {
  header?: string;
  description?: string;
  /** The line breaks of the description are paragraphs; not for one holding text from outside. */
  hasParagraphs?: boolean;
  allow?: string;
  deny?: string;
  /** The answer "yes" loses something for good. */
  destructive?: boolean;
  /**
   * The answer "yes" lets a plugin reach something. The refusal holds the focus, neither answer
   * is made to look like the expected one, and no toast covers them.
   */
  grantsAccess?: boolean;
  /** More about what is asked, which may arrive while the question is on screen. */
  details?: Component;
}) =>
  new Promise<boolean>((resolve) => {
    const dialogId = `askConfirmation-${++dialogCounter}`;
    let answered = false;

    const answer = (allowed: boolean) => {
      if (answered) {
        return;
      }

      answered = true;
      closeDialog(dialogId);
      resolve(allowed);
    };

    const variant = texts.destructive ? 'destructive' : undefined;

    showDialog(dialogId, CombinedDialog, {
      variant,
      buttonOkVariant: texts.grantsAccess ? 'secondary' : variant,
      safeDefault: texts.grantsAccess,
      coversToasts: texts.grantsAccess,
      header: texts.header,
      description: texts.description,
      descriptionClass: texts.hasParagraphs ? 'whitespace-pre-line' : undefined,
      details: texts.details,
      buttonOkText: texts.allow,
      buttonCancelText: texts.deny,
      onOk: () => answer(true),
      onCancel: () => answer(false),
      onOpenChange: (open: boolean) => {
        if (!open) {
          answer(false);
        }
      },
    });
  });
