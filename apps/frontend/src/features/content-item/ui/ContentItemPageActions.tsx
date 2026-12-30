import type { Component } from 'solid-js';

import MdiOpenInNewIcon from '~icons/mdi/open-in-new';

import type { ContentItem } from '@/features/content';

import {
  ContentInstallButton,
  ContentMisfitNote,
  useContentItemActions,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

/** Installing the project and opening its page, in the header of the content page. */
export const ContentItemPageActions: Component<{
  item: ContentItem | undefined;
  isLoading: boolean;
}> = (props) => {
  const [{ t }] = useTranslation();

  const { isInstalled, isInstalling, isPrefetching, misfit, requestInstall } =
    useContentItemActions(() => props.item);

  return (
    <div class='gap-1 flex flex-col items-end'>
      <div class='gap-2 flex'>
        <ContentInstallButton
          isInstalled={isInstalled()}
          isInstalling={isInstalling()}
          isLoading={props.isLoading || isPrefetching()}
          misfit={misfit()}
          disabled={isInstalled() || !props.item}
          onClick={requestInstall}
        />

        <CombinedTooltip
          label={t('content.openInBrowser')}
          as='div'
          class='size-min'
        >
          <IconButton
            variant='secondary'
            as='a'
            href={props.item?.url}
            target='_blank'
            rel='noreferrer'
            icon={MdiOpenInNewIcon}
            loading={props.isLoading}
          />
        </CombinedTooltip>
      </div>
      <ContentMisfitNote misfit={misfit()} />
    </div>
  );
};
