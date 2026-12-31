import type { JSX } from '@solidjs/web';

import { createContext, useContext } from 'solid-js';

/**
 * Texts that ui-kit components render on their own (close buttons, empty
 * tables, pagination). ui-kit does not depend on i18n: the app provides them.
 */
export type UiKitLabels = {
  close: string;
  noData: string;
  morePages: string;
  previous: string;
  next: string;
  ok: string;
  cancel: string;
  browse: string;
  notifications: string;
  loadFailed: string;
  retry: string;
  closeAll: string;
  collapse: string;
  dialogContent: string;
  moreBelow: string;
  moreNotifications: (count: number) => string;
  suggestions: string;
  showSuggestions: string;
  /** Said after an option that is the chosen one. */
  selected: string;
  optionCount: (count: number) => string;
};

const DEFAULT_UI_KIT_LABELS: UiKitLabels = {
  close: 'Close',
  noData: 'No data to display',
  morePages: 'More pages',
  previous: 'Previous',
  next: 'Next',
  ok: 'Ok',
  cancel: 'Cancel',
  browse: 'Browse',
  notifications: 'Notifications',
  loadFailed: 'Failed to load the data',
  retry: 'Retry',
  closeAll: 'Close all',
  collapse: 'Collapse',
  dialogContent: 'Details of the request',
  moreBelow: 'More below',
  moreNotifications: (count) => `${count} more`,
  suggestions: 'Suggestions',
  showSuggestions: 'Show suggestions',
  selected: 'selected',
  optionCount: (count) => `Options available: ${count}`,
};

const UiKitLabelsContext = createContext<UiKitLabels>(DEFAULT_UI_KIT_LABELS);

export type UiKitLabelsProviderProps = {
  /** A missing (undefined) label falls back to the English default. */
  labels: { [K in keyof UiKitLabels]?: UiKitLabels[K] | undefined };
  children?: JSX.Element;
};

export const UiKitLabelsProvider = (props: UiKitLabelsProviderProps) => {
  // Each label is read on access, so the labels follow the locale whether they come as getters
  // or as a new object. Not a `merge` default: an explicit `undefined` would override it.
  const value = new Proxy(DEFAULT_UI_KIT_LABELS, {
    get: (defaults, key) =>
      props.labels[key as keyof UiKitLabels] ??
      defaults[key as keyof UiKitLabels],
  });

  return (
    <UiKitLabelsContext value={value}>{props.children}</UiKitLabelsContext>
  );
};

export const useUiKitLabels = () => useContext(UiKitLabelsContext);
