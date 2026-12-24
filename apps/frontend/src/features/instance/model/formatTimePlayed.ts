import { dayjs } from '@/shared/format';

export const formatTimePlayedHumanized = (
  value: number,
  locale: string,
): string => {
  return dayjs.duration(value, 's').locale(locale).humanize();
};
