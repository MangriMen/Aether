import { isNil } from '@/shared/utils';

import type { ProgressEvent } from './progressEvent';

export interface ProgressBytesFormatters {
  formatSize: (bytes: number) => string;
  formatSpeed: (bytesPerSecond: number) => string;
}

/** `done / total · speed`; empty when the total size is unknown. */
export const formatProgressBytes = (
  payload: Pick<ProgressEvent, 'bytesDone' | 'bytesTotal' | 'speed'>,
  { formatSize, formatSpeed }: ProgressBytesFormatters,
): string => {
  const { bytesDone, bytesTotal, speed } = payload;

  if (isNil(bytesDone) || isNil(bytesTotal)) {
    return '';
  }

  const size = `${formatSize(bytesDone)} / ${formatSize(bytesTotal)}`;

  return isNil(speed) ? size : `${size} · ${formatSpeed(speed)}`;
};
