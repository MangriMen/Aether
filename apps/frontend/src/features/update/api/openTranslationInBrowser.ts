import { openUrl } from '@tauri-apps/plugin-opener';

import { LOCALES, type Locale, type TFunction } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { showToast } from '@/shared/ui-kit';

const maxTextLengthForTranslatorUrl = 5000;

export const openTranslationInBrowser = async (
  text: string,
  locale: Locale,
  t: TFunction,
) => {
  const { processedText, isTruncated } = preprocessTextForTranslation(text);

  const url = getGoogleTranslateUrl(processedText, locale);

  try {
    await openUrl(url);

    if (isTruncated) {
      showToast({
        title: t('update.changelogIsTooLong'),
        description: t('update.changelogIsTooLongDescription'),
        variant: 'warning',
        persistent: false,
      });
    }
  } catch (err) {
    showToast({
      title: t('common.failedToOpenBrowser'),
      description: t('update.failedToOpenBrowserWithChangelogDescription'),
      variant: 'destructive',
      persistent: false,
    });
    logError('Browser open error:', err);
  }
};

// The changelog is in English. A launcher in English says nothing about the language to
// translate to (the webview does not know the languages of the system either), so the
// translator picks it: the last one used there.
const getGoogleTranslateUrl = (text: string, locale: Locale) => {
  const target = locale === LOCALES.En ? '' : `&tl=${locale}`;

  return `https://translate.google.com/?sl=${LOCALES.En}${target}&text=${encodeURIComponent(text)}&op=translate`;
};

const preprocessTextForTranslation = (
  text: string,
): { processedText: string; isTruncated: boolean } => {
  if (text.length > maxTextLengthForTranslatorUrl) {
    const processedText = text.substring(0, maxTextLengthForTranslatorUrl);
    return { processedText, isTruncated: true };
  }

  return { processedText: text, isTruncated: false };
};
