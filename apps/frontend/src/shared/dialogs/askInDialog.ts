import type { Component } from 'solid-js';

import {
  closeDialog,
  showDialog,
  type DialogComponentProps,
} from './globalDialog';

// Every dialog gets its own id, so several can be open at once without replacing each other.
let dialogCounter = 0;

/**
 * Asks the user something in a dialog of its own, which gets a function to answer with. Resolves
 * with the answer, or with `undefined` when the dialog is closed any other way.
 */
export const askInDialog = <Answer, Props extends DialogComponentProps>(
  dialog: Component<Props>,
  propsWith: (answer: (value: Answer | undefined) => void) => Props,
) =>
  new Promise<Answer | undefined>((resolve) => {
    const dialogId = `question-${++dialogCounter}`;
    let answered = false;

    const answer = (value: Answer | undefined) => {
      if (answered) {
        return;
      }

      answered = true;
      closeDialog(dialogId);
      resolve(value);
    };

    showDialog<DialogComponentProps>(
      dialogId,
      dialog as Component<DialogComponentProps>,
      {
        ...propsWith(answer),
        onOpenChange: (open: boolean) => {
          if (!open) {
            answer(undefined);
          }
        },
      },
    );
  });
