import type { Component } from 'solid-js';

import { CombinedDialog, type CombinedDialogProps } from '@/shared/ui-kit';

import { askInDialog } from './askInDialog';

/**
 * Asks the user a yes-or-no question in a dialog. Resolves with the answer; closing the dialog
 * any other way is a "no".
 */
export const askConfirmation = async (texts: {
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
}): Promise<boolean> => {
  const variant = texts.destructive ? 'destructive' : undefined;

  const allowed = await askInDialog<boolean, CombinedDialogProps>(
    CombinedDialog,
    (answer) => ({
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
    }),
  );

  return allowed ?? false;
};
