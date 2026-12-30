import type { ProgressEvent } from './progressEvent';
import type { ProgressIndex } from './progressTree';

import { isProgressError } from './progressCard';

/**
 * The rows of the short list and of the window of the tasks: the roots of the tree, the failed
 * ones first. The rest keep the order they came in, so that nothing moves as work ends.
 */
export const getTaskList = (index: ProgressIndex): ProgressEvent[] => [
  ...index.roots.filter(isProgressError),
  ...index.roots.filter((root) => !isProgressError(root)),
];
