import type { JSX } from '@solidjs/web';

import { useTranslation } from '@/shared/i18n';
import {
  UiKitLabelsProvider,
  type UiKitLabelsProviderProps,
} from '@/shared/ui-kit';

export type UiKitLabelsFromI18nProps = { children?: JSX.Element };

/** Gives ui-kit its texts in the current locale. */
export const UiKitLabelsFromI18n = (props: UiKitLabelsFromI18nProps) => {
  const [{ t }] = useTranslation();

  const labels: UiKitLabelsProviderProps['labels'] = {
    get close() {
      return t('common.close');
    },
    get noData() {
      return t('common.noData');
    },
    get morePages() {
      return t('pagination.morePages');
    },
    get previous() {
      return t('pagination.previous');
    },
    get next() {
      return t('pagination.next');
    },
    get ok() {
      return t('common.ok');
    },
    get cancel() {
      return t('common.cancel');
    },
    get browse() {
      return t('common.browse');
    },
    get notifications() {
      return t('common.notifications');
    },
    get loadFailed() {
      return t('common.loadFailed');
    },
    get retry() {
      return t('common.retry');
    },
    get closeAll() {
      return t('toasts.closeAll');
    },
    get collapse() {
      return t('toasts.collapse');
    },
    get dialogContent() {
      return t('common.dialogContent');
    },
    get moreBelow() {
      return t('common.moreBelow');
    },
    moreNotifications: (count: number) =>
      t('toasts.more', { count }) ?? `+${count}`,
    get suggestions() {
      return t('common.suggestions');
    },
    get showSuggestions() {
      return t('common.showSuggestions');
    },
    get selected() {
      return t('common.selected');
    },
    optionCount: (count: number) =>
      t('common.optionCount', { count }) ?? String(count),
  };

  return (
    <UiKitLabelsProvider labels={labels}>{props.children}</UiKitLabelsProvider>
  );
};
