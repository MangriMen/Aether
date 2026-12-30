import { default as dayjs } from 'dayjs';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/en';
import 'dayjs/locale/ru';

dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);

export { dayjs };
