import type { Component } from 'solid-js';

import IconMdiOpenInNew from '~icons/mdi/open-in-new';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export const ContentOpenInBrowserButton: Component<{
  href: string | undefined;
  loading?: boolean;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={t('content.openInBrowser')}
      as='div'
      class='size-min'
    >
      <IconButton
        variant='secondary'
        as='a'
        href={props.href}
        target='_blank'
        rel='noreferrer'
        icon={IconMdiOpenInNew}
        loading={props.loading}
      />
    </CombinedTooltip>
  );
};
