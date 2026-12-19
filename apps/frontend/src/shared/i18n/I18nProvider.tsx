import type { JSX } from '@solidjs/web';

import * as i18n from '@solid-primitives/i18n';
import { makePersisted } from '@solid-primitives/storage';
import {
  createMemo,
  createEffect,
  createSignal,
  onMount,
  splitProps,
} from 'solid-js';

import { dayjs } from '@/shared/format';

import type { I18nContextType } from './i18nContext';
import type { Dictionary, Locale, RawDictionary } from './locales';

import { LOCALE_LS_KEY } from './i18nConstants';
import { I18nContext } from './i18nContext';
import { getSystemLocale } from './locales';

export type I18nProviderProps<
  Locale extends string,
  Dictionary extends i18n.BaseRecordDict,
> = {
  resources: Record<Locale, Dictionary>;
  fallbackLocale: Locale;
  children?: JSX.Element;
};

export const I18nProvider = (
  props: I18nProviderProps<Locale, RawDictionary>,
) => {
  const [local, others] = splitProps(props, ['resources', 'fallbackLocale']);

  const getLocale = (): Locale => {
    const locale = getSystemLocale();

    if (!locale || !(locale in local.resources)) {
      return local.fallbackLocale;
    }

    return locale as Locale;
  };

  const [locale, setLocale_] = makePersisted(
    createSignal<Locale>(getLocale()),
    {
      name: LOCALE_LS_KEY,
      // A stored value that is not a locale of ours falls back to the default
      deserialize: (raw) => {
        try {
          const stored: unknown = JSON.parse(raw);

          if (
            typeof stored === 'string' &&
            Object.hasOwn(local.resources, stored)
          ) {
            return stored as Locale;
          }
        } catch {
          // not JSON
        }

        return getLocale();
      },
    },
  );

  const dict = createMemo(() => i18n.flatten(local.resources[locale()]));

  // translator reads `dict` lazily on every call, inside the caller's scope
  // eslint-disable-next-line solid/reactivity
  const t = i18n.translator(dict, i18n.resolveTemplate);

  const setLocale = (locale: Locale) => {
    dayjs.locale(locale);
    // oxlint-disable-next-line @typescript-eslint/no-unsafe-function-type
    setLocale_(locale as Exclude<Locale, Function>);
  };

  const context: I18nContextType<Locale, Dictionary> = [
    {
      locale,
      dict,
      t,
    },
    {
      setLocale,
    },
  ];

  onMount(() => {
    dayjs.locale(locale());
  });

  createEffect(() => {
    document.documentElement.lang = locale();
  });

  return (
    <I18nContext.Provider value={context}>
      {others.children}
    </I18nContext.Provider>
  );
};
