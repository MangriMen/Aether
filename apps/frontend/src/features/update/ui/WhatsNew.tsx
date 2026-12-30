import type { ComponentProps } from '@solidjs/web';

import IconMdiContentCopy from '~icons/mdi/content-copy';
import IconMdiTranslate from '~icons/mdi/translate';
import { type Component, omit } from 'solid-js';

import { copyText } from '@/shared/clipboard';
import { useTranslation } from '@/shared/i18n';
import { MarkdownRenderer } from '@/shared/markdown';
import { CombinedTooltip, IconButton, showToast } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { openTranslationInBrowser } from '../api/openTranslationInBrowser';

export type WhatsNewProps = ComponentProps<'div'> & {
  changelogBody: string;
};

export const WhatsNew: Component<WhatsNewProps> = (props) => {
  const others = omit(props, 'changelogBody', 'class');

  const [{ t, locale }] = useTranslation();

  const handleCopyText = async () => {
    if (await copyText(props.changelogBody)) {
      showToast({
        title: t('update.changelogCopiedToClipboard'),
        variant: 'success',
      });
    } else {
      showToast({
        title: t('update.failedToCopyChangelogToClipboard'),
        variant: 'destructive',
        persistent: false,
      });
    }
  };

  const handleTranslateInBrowser = () => {
    void openTranslationInBrowser(props.changelogBody, locale(), t);
  };

  return (
    <div class={cn('mt-3 gap-2 flex flex-col', props.class)} {...others}>
      <div class='gap-2 flex items-end'>
        <h3 class='text-base font-medium'>{t('settings.whatsNew')}</h3>
        <CombinedTooltip
          label={t('common.copyToClipboard')}
          as={IconButton}
          class='pr-0.75'
          size='sm'
          variant='secondary'
          icon={IconMdiContentCopy}
          onClick={handleCopyText}
        />
        <CombinedTooltip
          label={t('update.translateChangelogInBrowser')}
          as={IconButton}
          class='pr-0.75'
          size='sm'
          variant='secondary'
          icon={IconMdiTranslate}
          onClick={handleTranslateInBrowser}
        />
      </div>
      <div class='rounded-lg bg-surface max-w-full overflow-auto border'>
        <MarkdownRenderer class='p-4' children={props.changelogBody} />
      </div>
    </div>
  );
};
