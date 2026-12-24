import type { Dayjs } from 'dayjs';

// The formats below come from the plugins registered there.
import './dayjs';

export const formatTime = (time: Dayjs) => {
  return time.format('LLL');
};

export const formatRelativeTime = (time: Dayjs) => {
  return time.fromNow();
};
