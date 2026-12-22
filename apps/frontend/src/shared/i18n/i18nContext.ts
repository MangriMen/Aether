import type {
  BaseRecordDict,
  NullableTranslator,
} from '@solid-primitives/i18n';
import type { Accessor } from 'solid-js';

import { createRequiredContext } from '@/shared/utils';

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

export const [I18nContext, useTranslation] = createRequiredContext<
  I18nContextType<Locale, Dictionary>
>('`useTranslate` must be used within a `I18nProvider` component');

export type TFunction = NullableTranslator<Dictionary>;
