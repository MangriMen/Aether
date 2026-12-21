import type {
  BaseRecordDict,
  NullableTranslator,
} from '@solid-primitives/i18n';
import type { Accessor } from 'solid-js';

import { createContext, useContext } from 'solid-js';

import type { Dictionary, Locale } from './locales';

type I18nContextValue<Locale, Dictionary extends BaseRecordDict> = {
  locale: Accessor<Locale>;
  dict: Accessor<Dictionary>;
  t: NullableTranslator<Dictionary>;
};

type I18nContextActions<Locale> = {
  setLocale: (locale: Locale) => void;
};

export type I18nContextType<Locale, Dictionary extends BaseRecordDict> = [
  I18nContextValue<Locale, Dictionary>,
  I18nContextActions<Locale>,
];

// A `null` default keeps our own error: Solid 2 throws its generic one for a context without default
export const I18nContext = createContext<I18nContextType<
  Locale,
  Dictionary
> | null>(null);

export type TFunction = NullableTranslator<Dictionary>;

const useI18nContext = () => {
  const value = useContext(I18nContext);

  if (!value) {
    throw new Error(
      '`useTranslate` must be used within a `I18nProvider` component',
    );
  }

  return value;
};

export const useTranslation = useI18nContext;
