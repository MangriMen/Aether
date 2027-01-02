import { askInDialog } from '@/shared/dialogs';

import type { OptionalFilesChoice } from '../model/optionalFiles';

import {
  OptionalFilesDialog,
  type OptionalFilesDialogProps,
} from './OptionalFilesDialog';

/** Resolves with which of the files the user takes, or with `undefined` when they call it off. */
export const showOptionalFiles = (
  question: Pick<
    OptionalFilesDialogProps,
    'files' | 'header' | 'description' | 'allow' | 'destructive'
  >,
) =>
  askInDialog<OptionalFilesChoice, OptionalFilesDialogProps>(
    OptionalFilesDialog,
    (answer) => ({ ...question, onAnswer: answer }),
  );
