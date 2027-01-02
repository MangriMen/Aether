import type { OptionalPackFileDto } from '@/platform/bindings/instance';

/** What of a pack the user may leave out of their instance. */
export type OptionalFile = OptionalPackFileDto;

/** Whether the user takes a file, by its id. */
export type OptionalFilesChoice = Record<OptionalFile['id'], boolean>;

/** What was chosen before, and for a file not chosen about yet, what the pack has it as. */
export const getInitialChoice = (files: OptionalFile[]): OptionalFilesChoice =>
  Object.fromEntries(
    files.map((file) => [file.id, file.selected ?? file.defaultEnabled]),
  );

export const hasNewFiles = (files: OptionalFile[]) =>
  files.some((file) => file.isNew);

/** Whether new files have to be told from the others: in a pack not imported yet all are new. */
export const hasOldAndNewFiles = (files: OptionalFile[]) =>
  hasNewFiles(files) && files.some((file) => !file.isNew);

/** The new files, which the user is asked about, before those they have chosen about. */
export const putNewFirst = (files: OptionalFile[]) => [
  ...files.filter((file) => file.isNew),
  ...files.filter((file) => !file.isNew),
];
